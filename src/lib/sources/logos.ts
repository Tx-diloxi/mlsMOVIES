import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { cached } from "./cache";

const execFileAsync = promisify(execFile);

/** Logo officiel du titre (typographie de l'affiche), récupéré depuis les pages publiques TMDB. */
export interface Logo {
  url: string;
  width: number;
  height: number;
  lang: string;
}

const HTML_LOGO_RE =
  /data-image-kind="title_logo"\s+data-image-url="(https:\/\/image\.tmdb\.org\/t\/p\/original\/[^"]+)"\s+data-image-width="(\d+)"\s+data-image-height="(\d+)"[^>]*data-language="([^"]+)"/g;
const MD_LOGO_RE = /https:\/\/image\.tmdb\.org\/t\/p\/original\/([A-Za-z0-9_-]+\.(?:png|svg|jpg|webp))/g;
const SIZE_RE = /\[(\d+)x(\d+)\]\(https:\/\/image\.tmdb\.org\/t\/p\/original\//g;

export function parseLogos(text: string, lang = ""): Logo[] {
  const out = new Map<string, Logo>();
  for (const m of text.matchAll(HTML_LOGO_RE)) {
    out.set(m[1], { url: m[1], width: Number(m[2]), height: Number(m[3]), lang: m[4] });
  }
  // Format renvoyé par r.jina.ai : lien « Afficher l'original » + mention de taille.
  const sizes = [...text.matchAll(SIZE_RE)].map((m) => ({ width: Number(m[1]), height: Number(m[2]) }));
  for (const m of text.matchAll(MD_LOGO_RE)) {
    const url = `https://image.tmdb.org/t/p/original/${m[1]}`;
    if (out.has(url)) continue;
    const size = sizes.shift();
    out.set(url, { url, width: size?.width ?? 0, height: size?.height ?? 0, lang });
  }
  return [...out.values()];
}

function score(logo: Logo): number {
  const ratio = logo.width / Math.max(1, logo.height);
  let s = 0;
  if (logo.lang === "fr-FR" || logo.lang === "fr") s += 100;
  else if (logo.lang === "en-US" || logo.lang === "en") s += 50;
  else if (!logo.lang || logo.lang === "null") s += 10;
  if (logo.width && ratio >= 2 && ratio <= 12) s += 30;
  if (logo.width >= 600) s += 20;
  if (logo.width >= 1200) s += 10;
  if (logo.height >= 80) s += 10;
  if (logo.url.endsWith(".svg")) s -= 30;
  return s;
}

/** File d'attente : on espace les requêtes pour ménager TMDB / le relais. */
let queue = Promise.resolve();
let nextAt = 0;
function paced<T>(work: () => Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    const wait = nextAt - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    nextAt = Date.now() + 500;
    return work();
  });
  queue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

async function fetchLogos(tmdbId: number, type: "movie" | "tv", lang: string): Promise<Logo[]> {
  const source = `https://www.themoviedb.org/${type}/${tmdbId}/images/logos?language=${lang}`;
  return paced(async () => {
    // TMDB bloque l'empreinte TLS de fetch et rate-limit l'IP du serveur : on passe par le lecteur public r.jina.ai.
    try {
      const res = await fetch(`https://r.jina.ai/${source}`, {
        headers: { Accept: "text/plain" },
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        const found = parseLogos(await res.text(), lang);
        if (found.length) return found;
      }
    } catch {
      /* repli direct */
    }
    try {
      const { stdout } = await execFileAsync(
        "curl",
        ["-sSL", "--max-time", "10", "-A", "Mozilla/5.0", source],
        { maxBuffer: 3_000_000 },
      );
      return parseLogos(stdout, lang);
    } catch {
      return [];
    }
  });
}

/**
 * Renvoie le meilleur logo de titre pour un identifiant TMDB (français d'abord, puis anglais).
 * `null` si aucun logo n'est publié : l'interface retombe sur le titre en texte.
 */
export async function getTitleLogo(tmdbId: number, type: "movie" | "tv"): Promise<string | null> {
  if (!Number.isInteger(tmdbId) || tmdbId < 1) return null;
  return cached(
    `logo:${type}:${tmdbId}`,
    (result: string | null) => (result ? 24 * 60 * 60_000 : 15 * 60_000),
    async () => {
      const fr = await fetchLogos(tmdbId, type, "fr-FR");
      const list = fr.length ? fr : await fetchLogos(tmdbId, type, "en-US");
      if (!list.length) return null;
      list.sort((a, b) => score(b) - score(a));
      const best = list[0];
      return best.url.endsWith(".svg")
        ? best.url
        : best.url.replace("/t/p/original/", "/t/p/w780/");
    },
  );
}
