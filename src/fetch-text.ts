// Fetch an answer as text, giving up when the server goes SILENT.
//
// A plain "abort after N seconds, cancelled once the headers arrive" leaves the
// body unguarded: a server that falls asleep or loses its disk halfway through
// a library page is then waited on forever. A cap on the whole request is no
// better, since a big page over a slow line legitimately takes minutes. So the
// clock restarts with every piece that arrives.
//
// Free of app imports: loaded by modules that run under `node --test`.

/** Rejects with an error named AbortError after `silenceMs` without a byte. */
export async function fetchText(
  url: string,
  init: RequestInit,
  silenceMs: number,
): Promise<{ response: Response; text: string }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let giveUp!: () => void;
  const silent = new Promise<never>((_, reject) => {
    giveUp = () => {
      reject(Object.assign(new Error('The server went silent.'), { name: 'AbortError' }));
      controller.abort();
    };
  });
  silent.catch(() => { /* only ever observed through the races below */ });
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(giveUp, silenceMs);
  };
  heard();
  try {
    const response = await Promise.race([fetch(url, { ...init, signal: controller.signal }), silent]);
    heard();
    const text = await Promise.race([readText(response, heard), silent]);
    return { response, text };
  } finally {
    clearTimeout(timer);
  }
}

async function readText(response: Response, heard: () => void): Promise<string> {
  const reader = response.body?.getReader?.();
  if (!reader) return response.text();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    heard();
    text += decoder.decode(value, { stream: true });
  }
}
