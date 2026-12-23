//! Tauri runs a plain command on the thread that draws the window. The ones
//! that wait for something else run beside it, so that the store keeps moving.

/// Not merely an async command: the blocking HTTP client may not be used on
/// the async runtime's own threads.
async fn beside<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|_| "The desktop app could not finish this request.".to_string())?
}

#[tauri::command]
pub async fn jellyfin_request(method: String, url: String, auth_header: Option<String>, token: Option<String>, body: Option<String>, dialect: Option<String>) -> Result<String, String> {
    beside(move || crate::jellyfin_request(method, url, auth_header, token, body, dialect)).await
}

#[tauri::command]
pub async fn jellyseerr_request(method: String, url: String, api_key: String, body: Option<String>) -> Result<String, String> {
    beside(move || crate::jellyseerr_request(method, url, api_key, body)).await
}

#[tauri::command]
pub async fn romm_request(method: String, url: String, auth_header: String, body: Option<String>, timeout_secs: Option<u64>) -> Result<String, String> {
    beside(move || crate::romm_request(method, url, auth_header, body, timeout_secs)).await
}
