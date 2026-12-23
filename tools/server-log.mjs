/**
 * Text from a browser, made fit for the server's log. Reports quote addresses,
 * and the ones for pictures and streams carry the household's login; and a line
 * break or terminal code in a report would write log lines of its own.
 */
export function logText(text) {
  return String(text)
    .replace(/((?:api_?key|(?:x-plex-|x-emby-|access_)?token)=)(?:"[^"]*"|\\"[^"\\]*\\"|[^&\s"'`)\\]+)/gi, '$1***')
    .replace(/\b(Bearer)\s+[\w.~+/-]+=*/gi, '$1 ***')
    .replace(/(\/\/)[^/\s@"'?#]+@/g, '$1***@')
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ');
}

// Endpoint POST /__log: receives client runtime crashes, unhandled rejections,
// and misconfiguration reports from src/error-telemetry.ts, outputting them
// directly to the server terminal / Docker logs.
export function clientErrorRelayPlugin() {
  const handler = (req, res, next) => {
    if (req.method !== "POST" || req.url !== "/__log") {
      next();
      return;
    }
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total <= 64 * 1024) chunks.push(c);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        const level = body.level === "warn" ? "WARN" : body.level === "info" ? "INFO" : "ERROR";
        const message = String(body.message || "(no message)");
        const source = body.source ? ` [${body.source}]` : "";
        const details = body.details ? ` | ${typeof body.details === "string" ? body.details : JSON.stringify(body.details)}` : "";
        const line = logText(`[client${source}] ${level}: ${message}${details}`);
        if (level === "ERROR") {
          console.error(line);
        } else if (level === "WARN") {
          console.warn(line);
        } else {
          console.log(line);
        }
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
  };
  return {
    name: "client-error-relay",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}
