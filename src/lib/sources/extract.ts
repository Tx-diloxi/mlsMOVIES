import { getText, isPublicHttp } from "./http";
import type { ProviderStream } from "./providers/types";

/**
 * Extraction du lien direct (MP4 / HLS) d'une page d'hébergeur vidéo (iframe).
 * Lit le HTML, décompacte au besoin le JavaScript « p.a.c.k.e.r. » et cherche `file:`, `sources:` ou une URL .m3u8/.mp4.
 * Les pages protégées par un anti-robot ou qui calculent le lien côté client (API, jeton) ne donnent rien : null.
 */

/** Décompacte un script `eval(function(p,a,c,k,e,d){…}('…',base,count,'a|b|c'.split('|')…))`. */
export function unpack(src: string): string | null {
  const m = /\}\('([\s\S]*?)',\s*(\d+)\s*,\s*(\d+)\s*,\s*'([\s\S]*?)'\.split\('\|'\)/.exec(src);
  if (!m) return null;
  const base = Number(m[2]);
  const words = m[4].split("|");
  const enc = (n: number): string =>
    (n < base ? "" : enc(Math.floor(n / base))) +
    ((n %= base) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
  const dict = new Map<string, string>();
  for (let i = Number(m[3]) - 1; i >= 0; i--) dict.set(enc(i), words[i] || enc(i));
  return m[1]
    .replace(/\\'/g, "'")
    .replace(/\\\\/g, "\\")
    .replace(/\b\w+\b/g, (w) => dict.get(w) ?? w);
}

const MEDIA = /^https?:\/\/[^\s"'\\]+?\.(?:m3u8|mp4)(?:\?[^\s"'\\]*)?$/i;
const PATTERNS = [
  /\b(?:file|src|source|video_url|streaming_url)\s*[:=]\s*["'](https?:\/\/[^"']+)["']/gi,
  /sources\s*:\s*\[\s*["'](https?:\/\/[^"']+)["']/gi,
  /["'](https?:\/\/[^"'\s\\]+\.(?:m3u8|mp4)(?:\?[^"'\s\\]*)?)["']/gi,
];

export function extractFromHtml(html: string): { url: string; kind: "mp4" | "hls" } | null {
  // Les pages écrivent souvent leurs URL dans du JS avec des « \/ » échappés (JSON) : on les normalise d'abord.
  html = html.replace(/\\\//g, "/");
  const texts = [html];
  for (const block of html.match(/eval\(function\(p,a,c,k,e,[dr]\)[\s\S]*?\.split\('\|'\)[^<]*/g) ??
    []) {
    const u = unpack(block);
    if (u) texts.push(u);
  }
  for (const text of texts)
    for (const re of PATTERNS)
      for (const m of text.matchAll(re)) {
        const url = m[1].replace(/\\\//g, "/");
        if (MEDIA.test(url) && !/(?:preview|thumb|sprite|poster)/i.test(url))
          return { url, kind: /\.m3u8/i.test(url) ? "hls" : "mp4" };
      }
  return null;
}

/** Page d'iframe → flux direct. Le Referer demandé à la lecture est l'origine de l'hébergeur. */
export async function extractDirect(
  iframeUrl: string,
  referer: string,
): Promise<Pick<ProviderStream, "kind" | "url" | "referer"> | null> {
  if (!isPublicHttp(iframeUrl)) return null;
  const { status, text } = await getText(iframeUrl, referer, 8000);
  if (status >= 400 || !text) return null;
  const found = extractFromHtml(text.slice(0, 2_000_000));
  if (!found || !isPublicHttp(found.url)) return null;
  return { kind: found.kind, url: found.url, referer: new URL(iframeUrl).origin + "/" };
}
