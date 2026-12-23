mod off_window;
mod steam;
mod steam_companion;
// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
use tauri::Manager;

fn redact_url(url_str: &str) -> String {
    if let Ok(mut parsed_url) = url::Url::parse(url_str) {
        if !parsed_url.username().is_empty() {
            let _ = parsed_url.set_username("[REDACTED]");
        }
        if parsed_url.password().is_some() {
            let _ = parsed_url.set_password(Some("[REDACTED]"));
        }
        let query_pairs: Vec<(String, String)> = parsed_url.query_pairs().map(|(k, v)| {
            let key = k.to_string();
            let lower_key = key.to_lowercase();
            if lower_key.contains("key") || lower_key.contains("token") || lower_key.contains("auth") || lower_key.contains("pass") || lower_key.contains("secret") || lower_key.contains("credential") {
                (key, "[REDACTED]".to_string())
            } else {
                (key, v.to_string())
            }
        }).collect();
        parsed_url.query_pairs_mut().clear();
        for (k, v) in query_pairs {
            parsed_url.query_pairs_mut().append_pair(&k, &v);
        }
        parsed_url.to_string()
    } else {
        url_str.to_string()
    }
}

/// The path comes from the media server: "--" makes mpv and VLC take whatever
/// follows as a film, as the web server's player endpoint already does.
fn film_args(path: &str) -> [&str; 2] {
    ["--", path]
}

#[tauri::command]
fn play_video(path: String) -> Result<String, String> {
    if cfg!(debug_assertions) {
        println!("[Video] Request to play: {}", redact_url(&path));
    }

    let play_path = if path.starts_with("http://") || path.starts_with("https://") {
        if let Ok(url) = url::Url::parse(&path) {
            let has_credentials = url.query_pairs().any(|(k, _)| {
                let lower_k = k.to_lowercase();
                lower_k.contains("key") || lower_k.contains("token") || lower_k.contains("auth")
            });
            if has_credentials {
                return Err("Security error: Cannot play remote URL containing credentials externally since no local path exists.".to_string());
            }
        }
        path
    } else {
        path
    };

    // Remote-friendly bindings, merged with mpv's builtin ones (same set as
    // the dev-server mpv endpoint in vite.config.ts): Up cycles subtitle
    // tracks (ending on "off"), Down cycles audio languages, OK pauses
    // (mpv's default Enter is "next playlist entry" — on a single film that
    // just quits), Back/Escape returns to the store. Left/Right still scrub.
    let input_conf = std::env::temp_dir().join("halcyon-mpv-input.conf");
    let _ = std::fs::write(
        &input_conf,
        "ESC quit\nBS quit\nENTER cycle pause\nKP_ENTER cycle pause\nUP cycle sub\nDOWN cycle audio\n",
    );

    // First, try running system mpv
    let mut command = std::process::Command::new("mpv");
    command
        .arg("--fs")
        .arg(format!("--input-conf={}", input_conf.display()))
        .arg("--osd-on-seek=msg-bar")
        .args(film_args(&play_path));
    
    let spawn_result = command.spawn();
    
    let child = match spawn_result {
        Ok(c) => c,
        Err(e) => {
            // Fallback: see if we can run via flatpak or look for VLC
            println!("mpv command failed: {}. Trying VLC as fallback...", e);
            let mut fallback = std::process::Command::new("vlc");
            fallback.arg("--fullscreen").args(film_args(&play_path));
            match fallback.spawn() {
                Ok(c) => c,
                Err(fe) => {
                    return Err(format!(
                        "Could not launch media player. mpv error: {}. vlc error: {}",
                        e, fe
                    ));
                }
            }
        }
    };

    // Wait in a background thread so the Tauri IPC bridge stays responsive
    // for CEC / power commands while the movie is playing.
    std::thread::spawn(move || {
        let mut child = child;
        match child.wait() {
            Ok(status) => println!("[Video] Media player exited: {:?}", status.code()),
            Err(e) => println!("[Video] Failed to wait for media player: {}", e),
        }
    });

    Ok("Playback launched".to_string())
}

#[tauri::command]
fn execute_cec_command(action: String) -> Result<String, String> {
    let cec_cmd = match action.as_str() {
        "wake" => "on 0\nas",
        "sleep" => "standby 0",
        _ => return Err(format!("Unknown CEC action: {}", action)),
    };

    println!("[CEC] Executing action '{}' (CEC commands: {})", action, cec_cmd);

    // Try to run cec-client
    let child = std::process::Command::new("cec-client")
        .args(["-s", "-d", "1"])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn();

    match child {
        Ok(mut c) => {
            use std::io::Write;
            if let Some(mut stdin) = c.stdin.take() {
                let _ = stdin.write_all(cec_cmd.as_bytes());
            }
            let output = c.wait_with_output().map_err(|e| format!("Failed to wait for cec-client: {}", e))?;
            let stdout_str = String::from_utf8_lossy(&output.stdout).into_owned();
            Ok(format!("CEC output: {}", stdout_str))
        }
        Err(e) => {
            // Log fallback
            let mock_msg = format!(
                "[CEC MOCK] Hardware not found (cec-client missing: {}). Command simulated: '{}'",
                e, cec_cmd
            );
            println!("{}", mock_msg);
            Ok(mock_msg)
        }
    }
}

#[tauri::command]
fn suspend_system() -> Result<String, String> {
    println!("[Power] Initiating system suspend...");
    
    // First, send CEC standby command to turn off TV
    let _ = execute_cec_command("sleep".to_string());
    
    // Now trigger systemctl suspend
    let status = std::process::Command::new("systemctl")
        .arg("suspend")
        .status();

    match status {
        Ok(s) if s.success() => Ok("System suspending...".to_string()),
        Ok(s) => Err(format!("systemctl suspend exited with error: {:?}", s.code())),
        Err(e) => Err(format!("Failed to execute systemctl suspend: {}", e)),
    }
}

#[tauri::command]
fn check_file_exists(path: String) -> bool {
    std::path::Path::new(&path).exists()
}

/// Is a redirect still this server? The same name and port, or its move from
/// plain HTTP to HTTPS.
fn stays_with_server(from: &url::Url, to: &url::Url) -> bool {
    from.host_str() == to.host_str()
        && ((from.scheme() == to.scheme() && from.port_or_known_default() == to.port_or_known_default())
            || (from.scheme() == "http" && to.scheme() == "https"))
}

/// The client for a server the household typed in. The logins these requests
/// carry belong to that server alone, and what another address answers (often
/// a sign-in page) is not its data.
fn server_client(timeout_secs: u64) -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() > 10 || !attempt.previous().last().is_some_and(|from| stays_with_server(from, attempt.url())) {
                attempt.error("redirect refused")
            } else {
                attempt.follow()
            }
        }))
        .build()
        .map_err(|e| format!("Failed to build reqwest client: {}", e))
}

fn send_failed(e: reqwest::Error) -> String {
    if e.is_redirect() {
        return "The server sent this request on to another address. Enter the server's final address instead.".to_string();
    }
    let server = e.url().map(server_name).unwrap_or_else(|| "the server".to_string());
    // The page shows these, and waits no longer for a request that "timed out".
    if e.is_connect() {
        let secure = e.url().is_some_and(|url| url.scheme() == "https");
        let certificate = if secure { ", and that its certificate is valid" } else { "" };
        return format!("Could not reach {server}. Check the address and that the server is running{certificate}.");
    }
    if e.is_timeout() { return format!("Request to {server} timed out."); }
    format!("Request to {server} failed: {}", e.without_url())
}

/// Name and port only: the rest of an address may carry a login.
fn server_name(url: &url::Url) -> String {
    let host = url.host_str().unwrap_or("the server");
    url.port().map_or(host.to_string(), |port| format!("{host}:{port}"))
}

/// What the server answered, in full.
fn answer_text(response: reqwest::blocking::Response) -> Result<String, String> {
    let url = response.url().clone();
    response.text().map_err(|e| send_failed(e.with_url(url)))
}

fn jellyfin_request(
    method: String,
    url: String,
    auth_header: Option<String>,
    token: Option<String>,
    body: Option<String>,
    dialect: Option<String>
) -> Result<String, String> {
    if cfg!(debug_assertions) {
        println!("[Jellyfin Request] {} {}", method, redact_url(&url));
    }

    let client = server_client(60)?;

    let req_method = reqwest::Method::from_bytes(method.as_bytes())
        .map_err(|e| format!("Invalid HTTP method: {}", e))?;

    let mut req = client.request(req_method, &url)
        .header("Content-Type", "application/json");

    // One `Authorization: MediaBrowser …, Token="…"` header — Jellyfin's own
    // scheme — instead of the legacy X-Emby-Authorization + X-MediaBrowser-Token
    // pair it inherited from Emby and has been unwinding since 10.9 (GH #53).
    // buildAuthorization (src/jellyfin.ts) normally composes the whole
    // credential and leaves `token` empty, but fold the halves here too so the
    // bridge is correct however it's called.
    if dialect.as_deref() == Some("emby") {
        if let Some(a) = auth_header { req = req.header("X-Emby-Authorization", a); }
        if let Some(t) = token { req = req.header("X-Emby-Token", t); }
    } else {
    let authorization = match (auth_header, token) {
        (Some(a), Some(t)) => Some(format!("{}, Token=\"{}\"", a, t)),
        (Some(a), None) => Some(a),
        (None, Some(t)) => Some(format!("MediaBrowser Token=\"{}\"", t)),
        (None, None) => None,
    };

    if let Some(a) = authorization {
        req = req.header("Authorization", a);
    }
    }

    if let Some(b) = body {
        req = req.body(b);
    }

    let response = req.send().map_err(send_failed)?;
    let http_code = response.status().as_u16();
    let body_str = answer_text(response)?;

    if http_code >= 400 {
        return Err(format!("HTTP error {}: {}", http_code, body_str));
    }

    if cfg!(debug_assertions) {
        println!("[Jellyfin OK] {} {} -> {} bytes", method, redact_url(&url), body_str.len());
    }
    Ok(body_str)
}

// Diagnostics sink. The webview's console goes to devtools, which a packaged
// build gives no way to open -- so a whole class of "it silently did nothing"
// bugs was undebuggable from inside the app. Mirror the in-app console to a
// file on disk instead, truncated once per boot so it always reads as the
// current session rather than an ever-growing pile.
//
// Lines arrive batched (see debug-log.ts) rather than one IPC hop each; this
// app idles for days and per-line invokes would be a real cost.
#[tauri::command]
fn append_debug_log(app: tauri::AppHandle, lines: Vec<String>, truncate: bool) -> Result<String, String> {
    use std::io::Write;
    let dir = app.path().app_log_dir().map_err(|e| format!("no log dir: {}", e))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("mkdir failed: {}", e))?;
    let path = dir.join("store-session.log");

    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .append(!truncate)
        .truncate(truncate)
        .open(&path)
        .map_err(|e| format!("open failed: {}", e))?;
    for line in &lines {
        writeln!(file, "{}", line).map_err(|e| format!("write failed: {}", e))?;
    }
    Ok(path.to_string_lossy().to_string())
}

fn jellyseerr_request(
    method: String,
    url: String,
    api_key: String,
    body: Option<String>
) -> Result<String, String> {
    if cfg!(debug_assertions) {
        println!("[Jellyseerr Request] {} {}", method, redact_url(&url));
    }

    let client = server_client(30)?;

    let req_method = reqwest::Method::from_bytes(method.as_bytes())
        .map_err(|e| format!("Invalid HTTP method: {}", e))?;

    let mut req = client.request(req_method, &url)
        .header("Content-Type", "application/json")
        .header("X-Api-Key", api_key);

    if let Some(b) = body {
        req = req.body(b);
    }

    let response = req.send().map_err(send_failed)?;
    let http_code = response.status().as_u16();
    let body_str = answer_text(response)?;

    if http_code >= 400 {
        return Err(format!("HTTP error {}: {}", http_code, body_str));
    }

    if cfg!(debug_assertions) {
        println!("[Jellyseerr OK] {} {} -> {} bytes", method, redact_url(&url), body_str.len());
    }
    Ok(body_str)
}

// T18: proxy a Romm REST request through the host (same rationale as
// jellyseerr_request: no CORS, and the host can reach a server the sandboxed
// webview can't). `auth_header` is the full Authorization header value the JS
// side computed (HTTP Basic or Bearer). `timeout_secs` is the page's own limit:
// a whole platform may take minutes, a connection check may not.
fn romm_request(
    method: String,
    url: String,
    auth_header: String,
    body: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<String, String> {
    if cfg!(debug_assertions) {
        println!("[Romm Request] {} {}", method, redact_url(&url));
    }

    let client = server_client(timeout_secs.unwrap_or(30))?;

    let req_method = reqwest::Method::from_bytes(method.as_bytes())
        .map_err(|e| format!("Invalid HTTP method: {}", e))?;

    let mut req = client.request(req_method, &url)
        .header("Content-Type", "application/json")
        .header("Authorization", auth_header);

    if let Some(b) = body {
        req = req.body(b);
    }

    let response = req.send().map_err(send_failed)?;
    let http_code = response.status().as_u16();
    let body_str = answer_text(response)?;

    if http_code >= 400 {
        return Err(format!("HTTP error {}: {}", http_code, body_str));
    }

    if cfg!(debug_assertions) {
        println!("[Romm OK] {} {} -> {} bytes", method, redact_url(&url), body_str.len());
    }
    Ok(body_str)
}

// T18: launch an emulator for a rented game. The command `template` is
// split into an argv array (program + args, see command_words); the literal
// token `{path}` is replaced by the rom `path` as a SINGLE argv element, and
// any `{path}` embedded in a larger token has the path substituted in place.
// Because we spawn with an argument array (never a shell string), an untrusted
// rom path can never inject shell syntax. Runs the child detached in a
// background thread so the IPC bridge stays responsive.
fn is_allowed_emulator(program: &str) -> bool {
    let path = std::path::Path::new(program);
    let file_name = match path.file_name().and_then(|f| f.to_str()) {
        Some(name) => name,
        None => return false,
    };
    
    let clean_name = file_name
        .strip_suffix(".exe")
        .unwrap_or(file_name)
        .to_lowercase();

    const ALLOWLIST: &[&str] = &[
        "retroarch",
        "mednafen",
        "mupen64plus",
        "pcsx2",
        "rpcs3",
        "dolphin-emu",
        "dolphin",
        "citra",
        "yuzu",
        "ryujinx",
        "ppsspp",
        "ppsspp-sdl",
        "mgba",
        "mgba-qt",
        "visualboyadvance",
        "vba-m",
        "snes9x",
        "bsnes",
        "fceux",
        "nestopia",
        "duckstation",
        "openemu",
        "es-de",
        "emulationstation",
        "retrodeck",
        "ares",
        "blastem",
        "kega-fusion",
        "fusion",
        "dosbox",
        "dosbox-staging",
        "dosbox-x",
        "scummvm",
        "flycast",
        "redream",
        "melonds",
        "desmume",
        "steam",
        "heroic",
        "lutris",
        "sameboy",
        "gearboy",
        "higan",
        "mesen",
        "simplemess",
        "mame",
        "fsuae",
        "vice",
        "x64",
        "x64sc",
        "x128",
        "xvic",
        "xpet",
        "xplus4",
        "xcbm2",
    ];

    ALLOWLIST.contains(&clean_name.as_str())
}

/// The words of a command: split at spaces, except inside double quotes. No
/// shell reads it, so nothing else in it has a meaning.
fn command_words(template: &str) -> Result<Vec<String>, String> {
    let mut words = Vec::new();
    let mut word: Option<String> = None;
    let mut quoted = false;
    for c in template.chars() {
        if c == '"' {
            quoted = !quoted;
            word.get_or_insert_with(String::new);
        } else if c.is_whitespace() && !quoted {
            words.extend(word.take());
        } else {
            word.get_or_insert_with(String::new).push(c);
        }
    }
    if quoted { return Err("The launch command has a quotation mark that is never closed.".to_string()); }
    words.extend(word);
    Ok(words)
}

#[tauri::command]
fn launch_game(template: String, path: String) -> Result<String, String> {
    let tokens = command_words(&template)?;
    if tokens.is_empty() {
        return Err("Empty launch command template.".to_string());
    }

    let program = tokens[0].replace("{path}", &path);
    
    if !is_allowed_emulator(&program) {
        return Err(format!("Program '{}' is not an allowed emulator.", program));
    }

    let args: Vec<String> = tokens[1..]
        .iter()
        .map(|t| t.replace("{path}", &path))
        .collect();

    println!("[Game Launch] {} {:?}", program, args);

    let mut command = std::process::Command::new(&program);
    command.args(&args);

    match command.spawn() {
        Ok(child) => {
            std::thread::spawn(move || {
                let mut child = child;
                match child.wait() {
                    Ok(status) => println!("[Game Launch] Emulator exited: {:?}", status.code()),
                    Err(e) => println!("[Game Launch] Failed to wait for emulator: {}", e),
                }
            });
            Ok("Game launched".to_string())
        }
        Err(e) => Err(format!("Could not launch emulator '{}': {}", program, e)),
    }
}



#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(steam::SteamState::default())
        .manage(steam_companion::CompanionState::default())
        .setup(|app| {
            let companion_only = std::env::var_os("HALCYON_STEAM_COMPANION").is_some();
            if companion_only {
                steam_companion::start(app.handle())?;
                if let Some(main) = app.get_webview_window("main") { let _ = main.hide(); }
            }
            #[cfg(debug_assertions)]
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(500));
                    if let Some(w) = handle.get_webview_window("main") {
                        w.open_devtools();
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            play_video,
            execute_cec_command,
            suspend_system,
            check_file_exists,
            off_window::jellyfin_request,
            off_window::jellyseerr_request,
            off_window::romm_request,
            launch_game,
            append_debug_log,
            steam::steam_connect,
            steam::steam_disconnect,
            steam::steam_library,
            steam::steam_reviews,
            steam::steam_launch,
            steam_companion::steam_companion_pending,
            steam_companion::steam_companion_approve,
            steam_companion::steam_companion_deny
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::sync::{Arc, Mutex};

    /// A server on a port of its own that gives every request the same answer
    /// and keeps what it was sent.
    fn server(answer: String) -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let mut stream = stream.unwrap();
                let mut bytes = [0u8; 4096];
                let length = stream.read(&mut bytes).unwrap();
                log.lock().unwrap().push(String::from_utf8_lossy(&bytes[..length]).to_lowercase());
                stream.write_all(answer.as_bytes()).unwrap();
            }
        });
        (address, seen)
    }
    fn ok(body: &str) -> String { format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()) }
    fn moved(to: &str) -> String { format!("HTTP/1.1 302 Found\r\nLocation: {to}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n") }

    #[test]
    fn a_login_is_not_carried_on_to_another_server() {
        let (other, seen) = server(ok("[]"));
        let (home, _) = server(moved(&format!("{other}/login")));
        let answers = [
            jellyseerr_request("GET".into(), format!("{home}/api"), "secret".into(), None),
            jellyfin_request("GET".into(), format!("{home}/Users"), None, Some("secret".into()), None, Some("emby".into())),
            romm_request("GET".into(), format!("{home}/api"), "Bearer secret".into(), None, None),
        ];
        let carried = seen.lock().unwrap().clone();
        assert!(carried.is_empty(), "{carried:?}");
        for answer in answers { assert!(answer.unwrap_err().contains("another address")); }
    }

    #[test]
    fn a_server_may_still_redirect_within_itself() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        std::thread::spawn(move || {
            for answer in [moved("/base/api"), ok("[1]")] {
                let (mut stream, _) = listener.accept().unwrap();
                let _ = stream.read(&mut [0u8; 4096]).unwrap();
                stream.write_all(answer.as_bytes()).unwrap();
            }
        });
        assert_eq!(jellyseerr_request("GET".into(), format!("http://{address}/api"), "secret".into(), None).unwrap(), "[1]");
    }

    #[test]
    fn a_failed_request_says_which_way_it_failed_and_not_with_what() {
        let ask = |address: &str, limit: u64| {
            let url = format!("{address}/Items?api_key=secret");
            server_client(limit).unwrap().get(url).send().map_err(send_failed).and_then(answer_text)
        };
        let closed = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        let nobody = ask(&format!("http://{closed}"), 5).unwrap_err();
        assert_eq!(nobody, format!("Could not reach {closed}. Check the address and that the server is running."));
        // One that takes the call and never speaks, one that stops halfway.
        for spoken in ["", "HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\n[1,"] {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let address = listener.local_addr().unwrap();
            std::thread::spawn(move || {
                let (mut stream, _) = listener.accept().unwrap();
                let _ = stream.read(&mut [0u8; 4096]).unwrap();
                stream.write_all(spoken.as_bytes()).unwrap();
                std::thread::sleep(std::time::Duration::from_secs(4));
            });
            // The page repeats a lost request, but not one that "timed out".
            assert_eq!(ask(&format!("http://{address}"), 1).unwrap_err(), format!("Request to {address} timed out."));
        }
    }

    #[test]
    fn a_game_server_gets_the_time_the_page_allows() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/api/roms", listener.local_addr().unwrap());
        let asked = std::time::Instant::now();
        let answer = romm_request("GET".into(), url, "Bearer k".into(), None, Some(1));
        assert!(answer.unwrap_err().ends_with("timed out."));
        assert!(asked.elapsed().as_secs() < 5);
    }

    #[test]
    fn a_redirect_may_only_stay_or_become_secure() {
        let same = |from: &str, to: &str| stays_with_server(&from.parse().unwrap(), &to.parse().unwrap());
        assert!(same("http://nas:8096/a", "http://nas:8096/b"));
        assert!(same("http://nas/a", "https://nas/a"));
        assert!(same("http://[fd00::1]:8096/a", "http://[fd00::1]:8096/b"));
        for (from, to) in [("https://nas/a", "http://nas/a"), ("http://nas/a", "http://nas:81/a"), ("https://nas/a", "https://nas.example/a")] {
            assert!(!same(from, to), "{from} {to}");
        }
    }

    #[test]
    fn a_slow_server_does_not_hold_the_window() {
        let app = tauri::test::mock_builder()
            .invoke_handler(tauri::generate_handler![off_window::jellyfin_request, off_window::jellyseerr_request, off_window::romm_request])
            .build(tauri::test::mock_context(tauri::test::noop_assets())).unwrap();
        let page = tauri::WebviewWindowBuilder::new(&app, "main", Default::default()).build().unwrap();
        for command in ["jellyfin_request", "jellyseerr_request", "romm_request"] {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let url = format!("http://{}/", listener.local_addr().unwrap());
            std::thread::spawn(move || {
                let (mut stream, _) = listener.accept().unwrap();
                let _ = stream.read(&mut [0u8; 4096]).unwrap();
                std::thread::sleep(std::time::Duration::from_millis(1500));
                stream.write_all(ok("[1]").as_bytes()).unwrap();
            });
            let (answer, answered) = std::sync::mpsc::channel();
            let asked = std::time::Instant::now();
            AsRef::<tauri::Webview<_>>::as_ref(&page).clone().on_message(tauri::webview::InvokeRequest {
                cmd: command.into(),
                callback: tauri::ipc::CallbackFn(0),
                error: tauri::ipc::CallbackFn(1),
                url: if cfg!(windows) { "http://tauri.localhost" } else { "tauri://localhost" }.parse().unwrap(),
                body: serde_json::json!({ "method": "GET", "url": url, "apiKey": "k", "authHeader": "a" }).into(),
                headers: Default::default(),
                invoke_key: tauri::test::INVOKE_KEY.into(),
            }, Box::new(move |_, _, response, _, _| { let _ = answer.send(response); }));
            assert!(asked.elapsed().as_millis() < 750, "{command} held the window for {:?}", asked.elapsed());
            match answered.recv_timeout(std::time::Duration::from_secs(10)).unwrap() {
                tauri::ipc::InvokeResponse::Ok(body) => assert_eq!(body.deserialize::<String>().unwrap(), "[1]"),
                tauri::ipc::InvokeResponse::Err(error) => panic!("{command}: {error:?}"),
            }
        }
    }

    #[test]
    #[cfg(unix)]
    fn an_emulator_in_a_folder_with_a_space_starts() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("halcyon games {}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (program, seen) = (dir.join("retroarch"), dir.join("seen"));
        std::fs::write(&program, format!("#!/bin/sh\nprintf '%s\\n' \"$@\" > '{0}.new'\nmv '{0}.new' '{0}'\n", seen.display())).unwrap();
        std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o755)).unwrap();
        let started = launch_game(format!("\"{}\" -L \"{}/a core.so\" {{path}}", program.display(), dir.display()), "/roms/A \"Game\".sfc".into());
        for _ in 0..100 { if seen.exists() { break; } std::thread::sleep(std::time::Duration::from_millis(20)); }
        let arguments = std::fs::read_to_string(&seen);
        std::fs::remove_dir_all(&dir).unwrap();
        started.unwrap();
        assert_eq!(arguments.unwrap(), format!("-L\n{}/a core.so\n/roms/A \"Game\".sfc\n", dir.display()));
    }

    #[test]
    fn a_command_is_split_at_spaces_outside_quotes() {
        let split = |template: &str| command_words(template).unwrap();
        assert_eq!(split("  retroarch -L  /cores/snes.so {path} "), ["retroarch", "-L", "/cores/snes.so", "{path}"]);
        assert_eq!(split(r#""C:\Program Files\RetroArch\retroarch.exe" "{path}""#), [r"C:\Program Files\RetroArch\retroarch.exe", "{path}"]);
        assert_eq!(split(r#"mame --rom="{path}" """#), ["mame", "--rom={path}", ""]);
        assert!(split("   ").is_empty());
        assert!(command_words(r#""/opt/my games/retroarch {path}"#).is_err());
    }

    #[test]
    fn a_film_reaches_the_player_only_as_a_film() {
        for path in ["/films/A Film (1999).mkv", "--fullscreen=no", "-v"] {
            assert_eq!(film_args(path), ["--", path]);
        }
    }
}
