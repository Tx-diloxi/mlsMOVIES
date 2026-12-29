import { SITE } from "@/lib/anime/site";

const siteHost = new URL(SITE).hostname;

/** Hôtes d'images relayés par /api/img (Referer ou cache navigateur). */
export function isProxiedImageHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === siteHost ||
    h.endsWith(`.${siteHost}`) ||
    h === "image.tmdb.org" ||
    h === "media.themoviedb.org" ||
    h === "cdn.toonaki.com"
  );
}

export function imageReferer(src: string): string {
  try {
    const host = new URL(src).hostname.toLowerCase();
    if (host === "cdn.toonaki.com") return "https://toonaki.com/fr";
    if (host === siteHost || host.endsWith(`.${siteHost}`)) return `${SITE}/`;
  } catch {
    /* repli */
  }
  return `${SITE}/`;
}

/** Passe une image externe par le site : elle devient de même origine et se met en cache. */
export function imageUrl(src: string): string {
  if (!src) return src;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && isProxiedImageHost(url.hostname)
      ? `/api/img?u=${encodeURIComponent(src)}`
      : src;
  } catch {
    return src;
  }
}
