/**
 * Accès public à r.jina.ai (lecteur de pages) partagé par les scrapers TMDB.
 * Les requêtes sont limitées en débit (2 en vol, espacement des départs) pour ne pas
 * déclencher les protections de TMDB ni les quotas du relais.
 */

export type JinaFormat = "markdown" | "html";

export interface JinaOptions {
  format?: JinaFormat;
  timeoutMs?: number;
  /** Nombre de nouvelles tentatives après un échec réseau / 429 / 5xx. */
  retries?: number;
}

export interface JinaResult {
  text: string;
  format: JinaFormat;
}

const MAX_CONCURRENT = 2;
const MIN_START_GAP_MS = 300;

let active = 0;
let nextStart = 0;
const waiters: (() => void)[] = [];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function acquire(): Promise<() => void> {
  while (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  active++;
  const now = Date.now();
  const wait = Math.max(0, nextStart - now);
  nextStart = Math.max(now, nextStart) + MIN_START_GAP_MS;
  if (wait > 0) await sleep(wait);
  return () => {
    active--;
    waiters.shift()?.();
  };
}

/** Page de challenge Cloudflare renvoyée à la place de la page demandée. */
export function looksLikeChallenge(text: string): boolean {
  if (!text) return false;
  // Seul le début de la page compte : une vraie page peut citer le script Cloudflare plus loin
  // (Letterboxd le fait). Le titre vient de la balise <title> (HTML) ou de « Title: » (Markdown).
  const head = text.slice(0, 4000);
  return (
    /<title>\s*(?:Just a moment|Attention Required)/i.test(head) ||
    /^Title:\s*Just a moment/im.test(head) ||
    /Checking your browser/i.test(head) ||
    /data-challenge=/.test(head)
  );
}

/**
 * Récupère une URL publique à travers r.jina.ai. Renvoie `null` si le service échoue
 * ou renvoie un challenge anti-robot.
 */
export async function fetchJina(
  targetUrl: string,
  options: JinaOptions = {},
): Promise<JinaResult | null> {
  const format = options.format ?? "markdown";
  const timeoutMs = options.timeoutMs ?? 22_000;
  const retries = Math.max(0, options.retries ?? 1);
  const endpoint = `https://r.jina.ai/${targetUrl}`;
  const headers: Record<string, string> =
    format === "html"
      ? { Accept: "text/html", "x-respond-with": "html" }
      : { Accept: "text/plain" };

  for (let attempt = 0; attempt <= retries; attempt++) {
    const release = await acquire();
    try {
      const res = await fetch(endpoint, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      if (!res.ok) {
        // 4xx (hors 429) : inutile de réessayer.
        if (res.status === 429 || res.status >= 500) {
          if (attempt < retries) {
            await sleep(600 * (attempt + 1));
            continue;
          }
        }
        return null;
      }
      if (looksLikeChallenge(text)) return null;
      if (!text.trim()) return null;
      return { text, format };
    } catch {
      if (attempt < retries) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      return null;
    } finally {
      release();
    }
  }
  return null;
}
