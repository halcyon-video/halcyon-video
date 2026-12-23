// Free of app imports so tests can load it under `node --test`.

/** Is this hls.js error the server's last word on the stream? Rejected
 *  credentials, an address it does not know, an answer that is no playlist:
 *  startLoad() cannot restart a failed initial manifest, so trying to recover
 *  only held the viewer behind the spinner until the watchdog gave up. */
export function streamRefused(data: { details?: string; response?: { code?: number } }): boolean {
  const code = data.response?.code ?? 0;
  if (code === 401 || code === 403) return true;
  return data.details === 'manifestParsingError'
    || (data.details === 'manifestLoadError' && code >= 400 && code < 500 && code !== 408 && code !== 429);
}
