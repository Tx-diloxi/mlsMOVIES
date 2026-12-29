export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36";

export async function getText(url: string, referer: string, timeoutMs = 10000) {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/json,*/*",
        "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
        Referer: referer,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: res.status, text: res.status < 400 ? await res.text() : "" };
  } catch {
    return { status: 0, text: "" };
  }
}

/** Rend la main au bout de `ms` (rejette avec « délai ») ; le minuteur est toujours libéré. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>(
    (_, no) => (timer = setTimeout(() => no(new Error("délai")), ms)),
  );
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Évite de faire chercher au serveur des adresses internes si un site source pointe une iframe vers elles. */
export function isPublicHttp(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname;
    return !(
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      /^(?:\d{1,3}\.){3}\d{1,3}$/.test(h) ||
      h.includes(":")
    );
  } catch {
    return false;
  }
}

/** Liens connus pour répondre 502 : proxy « /px/ » de vidzy. À ne jamais servir quand un autre flux existe. */
export const isDeadLink = (url: string): boolean =>
  /^https:\/\/[a-z0-9.-]*vidzy\.org\/px\//i.test(url);
