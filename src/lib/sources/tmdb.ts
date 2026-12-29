import { cached } from "./cache";
import { fetchJina, looksLikeChallenge } from "./jina";
import { normTitle } from "./normalize";

/** Métadonnées publiques TMDB (casting, synopsis, affiche, bandes-annonces) avec préférence VF. */

import {
  type TmdbCast,
  type TmdbCrew,
  type TmdbExtras,
  type TmdbMedia,
  type TmdbMeta,
  type TmdbPerson,
  type TmdbPersonCredit,
  type TmdbSearchResult,
  type TmdbVideo,
  type TmdbVideoLang,
  type TmdbVideoType,
  rankVideos,
  isVoiceRole,
} from "./tmdb-shared";
export * from "./tmdb-shared";

export const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

const IMAGE_FILE = /^[A-Za-z0-9._-]+$/;

/** Normalise une URL TMDB (media.themoviedb.fr etc.) vers image.tmdb.org et la taille voulue. */
export function normalizeTmdbImage(
  raw: string | null | undefined,
  size: string,
): string | undefined {
  if (!raw) return undefined;
  let url: URL;
  try {
    url = new URL(raw, "https://image.tmdb.org");
  } catch {
    return undefined;
  }
  if (url.hostname !== "image.tmdb.org" && url.hostname !== "media.themoviedb.org")
    return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  // /t/p/<taille>/<fichier>, ou le chemin court de l'API officielle : /<fichier>.
  const bare = parts.length === 1 && raw.trim().startsWith("/");
  if (!bare && (parts.length < 4 || parts[0] !== "t" || parts[1] !== "p")) return undefined;
  const file = parts[parts.length - 1];
  if (!IMAGE_FILE.test(file)) return undefined;
  return `${TMDB_IMAGE_BASE}/${size}/${file}`;
}

export function parseRuntimeMinutes(text: string): number | undefined {
  const h = /(\d+)\s*h\s*(\d+)?\s*m?/i.exec(text);
  if (h) return Number(h[1]) * 60 + Number(h[2] ?? 0);
  const m = /(\d+)\s*m\b/i.exec(text);
  return m ? Number(m[1]) : undefined;
}

function parseIsoDuration(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?/i.exec(value);
  if (!m) return undefined;
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) || undefined;
}

export function cleanText(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\\\[/g, "[")
    .replace(/\\\]/g, "]")
    .replace(/\s+/g, " ")
    .trim();
}

function mapVideoType(raw: string | undefined): TmdbVideoType {
  const t = (raw ?? "").toLowerCase();
  if (t.includes("trailer")) return "Trailer";
  if (t.includes("teaser")) return "Teaser";
  if (t.includes("clip") || t.includes("extrait")) return "Clip";
  if (t.includes("behind") || t.includes("coulisse")) return "Behind the Scenes";
  if (t.includes("featurette") || t.includes("bonus")) return "Featurette";
  return "Other";
}

function detectVideoLang(text: string): TmdbVideoLang {
  if (/\[VF\]|\(VF\)|\bVF\b/i.test(text)) return "VF";
  if (/\[VOST(?:FR)?\]|\(VOST(?:FR)?\)|\bVOST(?:FR)?\b/i.test(text)) return "VOST";
  if (/\[VO\]|\(VO\)|\bVO\b/i.test(text)) return "VO";
  if (/\bfrançais\b/i.test(text)) return "VF";
  if (/\banglais\b/i.test(text)) return "VO";
  return "AUTRE";
}

function dedupeVideos(videos: TmdbVideo[]): TmdbVideo[] {
  const byKey = new Map<string, TmdbVideo>();
  for (const video of videos) {
    const prev = byKey.get(video.key);
    if (!prev) {
      byKey.set(video.key, video);
      continue;
    }
    const richerLang = prev.lang === "AUTRE" && video.lang !== "AUTRE";
    const richerType = prev.type === "Other" && video.type !== "Other";
    const longerTitle = video.title.length > prev.title.length;
    if (richerLang || richerType || (prev.lang === video.lang && longerTitle)) {
      byKey.set(video.key, { ...video, type: richerType ? video.type : prev.type });
    }
  }
  return [...byKey.values()];
}

const MONTHS =
  "(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)";
const TRAILING_DATE = new RegExp(`\\s*\\d{1,2}\\s+${MONTHS}\\s+\\d{4}\\s*$`, "i");

function cleanVideoTitle(raw: string): string {
  let title = cleanText(raw).replace(TRAILING_DATE, "").trim();
  title = title.replace(/\s*·\s*$/, "").trim();
  title = title.replace(/\s*(?:anglais|français|francais)$/i, "").trim();
  return title || "Bande-annonce";
}

/**
 * Parse la page Markdown TMDB (via r.jina.ai) d'un film ou d'une série.
 * Fonction pure pour pouvoir être testée hors-ligne.
 */
export function parseTmdbMarkdown(text: string, media: TmdbMedia = "movie", id = 0): TmdbMeta {
  const meta: TmdbMeta = { id, media, genres: [], cast: [], crew: [], videos: [] };
  if (!text || looksLikeChallenge(text)) return meta;
  const lines = text.replace(/\r\n/g, "\n").split("\n");

  // Titre + année : « ## [Dune : Deuxième partie](…/movie/693134-…) (2024) »
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m =
      /^##\s+\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/(movie|tv)\/\d+[^)]*\)\s*\((\d{4})\)/.exec(
        line,
      );
    if (!m) continue;
    meta.title = cleanText(m[1]);
    meta.year = Number(m[3]);
    // Ligne de faits : « PG-13 01/03/2024 (US) [Genre](…) et [Genre](…) 2h 45m »
    for (let j = i + 1; j < Math.min(lines.length, i + 12); j++) {
      const factLine = lines[j];
      if (!/\/genre\/\d+/.test(factLine)) continue;
      for (const g of factLine.matchAll(/\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/genre\//g)) {
        const genre = cleanText(g[1]);
        if (genre && !meta.genres.includes(genre)) meta.genres.push(genre);
      }
      const beforeGenre = factLine.slice(0, factLine.indexOf("["));
      const tokens = beforeGenre.trim().split(/\s+/).filter(Boolean);
      if (tokens.length) {
        const first = tokens[0];
        if (/^[A-Z0-9][A-Z0-9+-]{0,7}$/i.test(first) && !/^\d+$/.test(first))
          meta.certification = first;
      }
      const runtime = parseRuntimeMinutes(factLine);
      if (runtime) meta.runtime = runtime;
      break;
    }
    // Tagline : dernier titre de niveau 3 avant « ### Synopsis ».
    const synopsisIdx = lines.findIndex(
      (l, index) => index > i && /^###\s+Synopsis\s*$/i.test(l.trim()),
    );
    if (synopsisIdx > -1) {
      for (let k = synopsisIdx - 1; k > i; k--) {
        const t = lines[k].trim();
        if (!t) continue;
        if (/^###\s+(.+)$/.test(t)) {
          const value = cleanText(t.replace(/^###\s+/, ""));
          if (!/^(Synopsis|Médias|Réseaux|Distribution)$/i.test(value)) meta.tagline = value;
          break;
        }
      }
      // Synopsis : paragraphe qui suit.
      const paragraph: string[] = [];
      for (let k = synopsisIdx + 1; k < lines.length; k++) {
        const t = lines[k].trim();
        if (!t) {
          if (paragraph.length) break;
          continue;
        }
        if (/^\d+\.\s/.test(t) || /^###\s/.test(t) || /^\[!?\[/.test(t)) break;
        paragraph.push(t);
      }
      if (paragraph.length) meta.overview = cleanText(paragraph.join(" "));
    }
    break;
  }

  // Équipe : entrées numérotées « [Nom](…/person/…) » suivies de leur fonction.
  const castHeadingIdx = lines.findIndex((l) =>
    /^###\s+(Têtes d'affiche|Distribution des rôles|Casting)\s*$/i.test(l.trim()),
  );
  const crewEnd = castHeadingIdx > -1 ? castHeadingIdx : Math.min(lines.length, 400);
  for (let i = 0; i < crewEnd; i++) {
    const m = /^\d+\.\s+\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/person\//.exec(
      lines[i].trim(),
    );
    if (!m) continue;
    let job = "";
    for (let k = i + 1; k < Math.min(lines.length, i + 6); k++) {
      const t = lines[k].trim();
      if (!t) continue;
      if (/^\d+\.\s/.test(t) || /^###\s/.test(t)) break;
      if (/^\[/.test(t)) continue;
      job = cleanText(t);
      break;
    }
    const name = cleanText(m[1]);
    if (name && job && !meta.crew.some((c) => c.name === name && c.job === job)) {
      meta.crew.push({ name, job });
    }
  }

  // Casting : section « Têtes d'affiche » / « Distribution des rôles ».
  if (castHeadingIdx > -1) {
    let current: TmdbCast | null = null;
    const flush = () => {
      if (current && current.name && !meta.cast.some((c) => c.name === current!.name)) {
        meta.cast.push(current);
      }
      current = null;
    };
    for (let i = castHeadingIdx + 1; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.trim();
      if (/^###\s+/.test(line)) break;
      const start =
        /^\d+\.\s+\[!\[Image \d+:[^\]]*\]\((https?:\/\/[^)]+)\)\]\(https:\/\/www\.themoviedb\.org\/person\/(\d+)[^)]*\)/.exec(
          line,
        );
      if (start) {
        flush();
        current = {
          id: Number(start[2]) || undefined,
          name: "",
          profile: normalizeTmdbImage(start[1], "w185"),
        };
        continue;
      }
      if (!current) continue;
      const personLink = /^\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/person\/[^)]*\)$/.exec(
        line,
      );
      if (personLink) {
        current.name = cleanText(personLink[1]);
        continue;
      }
      if (!line) continue;
      if (/^\[?Afficher davantage/.test(line) || /^\[Distribution/.test(line)) continue;
      if (/^\d+\s+épisodes?$/i.test(line)) continue;
      if (/^!?\[/.test(line)) continue;
      if (!current.character && current.name)
        current.character = cleanText(line.replace(/^[-•]\s*/, ""));
    }
    flush();
    meta.cast = meta.cast.slice(0, 12);
  }

  // Images : affiche et fond d'écran.
  const posterMatch =
    /https:\/\/(?:media|image)\.themoviedb\.org\/t\/p\/(?:w300_and_h450_face|w500|w342|w600_and_h900_face)\/[A-Za-z0-9._-]+/.exec(
      text,
    );
  if (posterMatch) meta.poster = normalizeTmdbImage(posterMatch[0], "w500");
  const backdropMatch =
    /https:\/\/(?:media|image)\.themoviedb\.org\/t\/p\/(?:w533_and_h300_face|w780|w1280|w1920_and_h800_multi_faces)\/[A-Za-z0-9._-]+/.exec(
      text,
    );
  if (backdropMatch) meta.backdrop = normalizeTmdbImage(backdropMatch[0], "w1280");

  // Vidéos : les liens /video/play?key=… avec leur libellé et la section courante.
  const videos: TmdbVideo[] = [];
  for (const line of lines) {
    if (!line.includes("/video/play") || !line.includes("key=")) continue;
    // Repère de section (Amorces, Extraits, etc.) pour typer chaque vidéo.
    const markers: { index: number; type: TmdbVideoType }[] = [];
    for (const [label, type] of [
      ["Bandes-annonces", "Trailer"],
      ["Amorces", "Teaser"],
      ["Extraits", "Clip"],
      ["Dans les coulisses", "Behind the Scenes"],
      ["Bonus", "Featurette"],
    ] as const) {
      let at = line.indexOf(label);
      while (at > -1) {
        markers.push({ index: at, type });
        at = line.indexOf(label, at + label.length);
      }
    }
    markers.sort((a, b) => a.index - b.index);
    for (const m of line.matchAll(
      /\[((?:\\.|[^\]\\])*?)\]\(https:\/\/www\.themoviedb\.org\/video\/play\?[^)]*key=([A-Za-z0-9_-]{11})[^)]*\)/g,
    )) {
      const rawTitle = m[1];
      const key = m[2];
      const at = m.index ?? 0;
      let type: TmdbVideoType = "Trailer";
      for (const marker of markers)
        if (marker.index < at && marker.type !== "Trailer") type = marker.type;
      // Les libellés de type dans le titre priment (ex. « Bande-annonce », « Teaser »).
      const title = cleanVideoTitle(rawTitle);
      const lower = title.toLowerCase();
      if (/teaser|amorce/.test(lower)) type = "Teaser";
      else if (/clip|extrait/.test(lower)) type = "Clip";
      else if (/behind|coulisse/.test(lower)) type = "Behind the Scenes";
      else if (/featurette|bonus/.test(lower)) type = "Featurette";
      else if (/bande[- ]annonce|trailer/.test(lower)) type = "Trailer";
      const lang = detectVideoLang(title);
      videos.push({ key, title, lang, type, site: "YouTube" });
    }
  }
  meta.videos = rankVideos(dedupeVideos(videos));

  return meta;
}

interface JsonLdMovie {
  "@type"?: string | string[];
  name?: string;
  description?: string;
  image?: string;
  duration?: string;
  datePublished?: string;
  startDate?: string;
  genre?: string | string[];
  aggregateRating?: { ratingValue?: number | string; ratingCount?: number | string };
  countryOfOrigin?: { name?: string }[];
  actor?: { name?: string }[];
  director?: { name?: string }[];
  creator?: { name?: string }[];
}

function htmlDecode(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/** Parse la page HTML TMDB (quand r.jina.ai arrive à la charger) : notation, tagline, vidéos. */
export function parseTmdbHtml(html: string, media: TmdbMedia = "movie", id = 0): TmdbMeta {
  const meta: TmdbMeta = { id, media, genres: [], cast: [], crew: [], videos: [] };
  if (!html || looksLikeChallenge(html)) return meta;

  for (const m of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let data: unknown;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const list = Array.isArray(data) ? data : [data];
    for (const item of list) {
      const d = item as JsonLdMovie;
      const type = Array.isArray(d?.["@type"]) ? d["@type"].join(",") : d?.["@type"];
      if (!type || !/(Movie|TVSeries|TVShow|TVSeason)/i.test(type) || !d.name) continue;
      meta.title ??= htmlDecode(d.name);
      if (d.description) meta.overview ??= htmlDecode(d.description);
      if (Array.isArray(d.genre)) meta.genres = d.genre.filter(Boolean);
      else if (typeof d.genre === "string") meta.genres = [d.genre];
      const runtime = parseIsoDuration(d.duration);
      if (runtime) meta.runtime = runtime;
      const year = Number(/^(\d{4})/.exec(d.datePublished ?? d.startDate ?? "")?.[1] ?? "");
      if (year) meta.year = year;
      if (d.aggregateRating) {
        const rating = Number(d.aggregateRating.ratingValue);
        const count = Number(d.aggregateRating.ratingCount);
        if (Number.isFinite(rating) && rating > 0) meta.rating = rating;
        if (Number.isFinite(count) && count > 0) meta.voteCount = count;
      }
      if (d.image) meta.poster = normalizeTmdbImage(d.image, "w500");
      if (Array.isArray(d.countryOfOrigin)) {
        meta.countries = d.countryOfOrigin.map((c) => c.name).filter((n): n is string => !!n);
      }
      if (Array.isArray(d.actor)) {
        meta.cast = d.actor
          .map((a) => ({ name: htmlDecode(a.name ?? "") }))
          .filter((a) => a.name)
          .slice(0, 12);
      }
      for (const person of [...(d.director ?? []), ...(d.creator ?? [])]) {
        if (!person.name) continue;
        if (!meta.crew.some((c) => c.name === person.name)) {
          meta.crew.push({
            name: htmlDecode(person.name),
            job: media === "tv" ? "Création" : "Réalisation",
          });
        }
      }
    }
  }

  const tagline = /<h3[^>]*class=["'][^"']*tagline[^"']*["'][^>]*>([\s\S]*?)<\/h3>/i.exec(html);
  if (tagline) {
    const text = htmlDecode(tagline[1].replace(/<[^>]+>/g, " ")).trim();
    if (text) meta.tagline ??= text;
  }
  const runtime = /<span[^>]*class=["'][^"']*runtime[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(html);
  if (runtime) {
    const minutes = parseRuntimeMinutes(htmlDecode(runtime[1].replace(/<[^>]+>/g, " ")).trim());
    if (minutes) meta.runtime ??= minutes;
  }
  const cert = /<span[^>]*class=["'][^"']*certification[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(
    html,
  );
  if (cert) {
    const text = htmlDecode(cert[1].replace(/<[^>]+>/g, " ")).trim();
    if (text) meta.certification ??= text;
  }
  if (!meta.title) {
    const titleTag = /<title>([^<]+)<\/title>/i.exec(html);
    if (titleTag) {
      const t = htmlDecode(titleTag[1])
        .replace(/\s*[—|-]\s*The Movie Database.*$/i, "")
        .trim();
      const m = /^(.*?)\s*\((\d{4})\)/.exec(t);
      if (m) {
        meta.title = m[1].trim();
        meta.year ??= Number(m[2]);
      }
    }
  }

  // Fond d'écran : og:image contient l'affiche puis le backdrop.
  const ogImages = [
    ...html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi),
  ].map((m) => m[1]);
  for (const raw of ogImages) {
    if (/\/t\/p\/(?:w780|w1280|w1920)/.test(raw) || /multi_faces/.test(raw)) {
      meta.backdrop ??= normalizeTmdbImage(raw, "w1280");
    } else {
      meta.poster ??= normalizeTmdbImage(raw, "w500");
    }
  }
  const backdropMeta =
    /<meta[^>]+property=["']og:image["'][^>]+content=["'](https:\/\/(?:media|image)\.themoviedb\.org\/t\/p\/[^"']+_multi_faces[^"']*)["']/i.exec(
      html,
    );
  if (backdropMeta) meta.backdrop ??= normalizeTmdbImage(backdropMeta[1], "w1280");

  // Vidéos : attributs data-id / data-title des lecteurs TMDB.
  const videos: TmdbVideo[] = [];
  for (const tag of html.matchAll(/<[^>]*(?:play_trailer|data-site=["']YouTube["'])[^>]*>/gi)) {
    const chunk = tag[0];
    const key =
      /data-id=["']([A-Za-z0-9_-]{11})["']/.exec(chunk)?.[1] ??
      /key=([A-Za-z0-9_-]{11})/.exec(chunk)?.[1];
    if (!key) continue;
    const title = cleanVideoTitle(
      htmlDecode(/data-title=["']([^"']*)["']/.exec(chunk)?.[1] ?? "Bande-annonce"),
    );
    const lower = title.toLowerCase();
    let type: TmdbVideoType = "Trailer";
    if (/teaser|amorce/.test(lower)) type = "Teaser";
    else if (/clip|extrait/.test(lower)) type = "Clip";
    else if (/behind|coulisse/.test(lower)) type = "Behind the Scenes";
    else if (/featurette|bonus/.test(lower)) type = "Featurette";
    videos.push({ key, title, lang: detectVideoLang(title), type, site: "YouTube" });
  }
  meta.videos = rankVideos(dedupeVideos(videos));

  return meta;
}

/** Fusionne les sources de métadonnées : les champs renseignés les plus riches gagnent. */
export function mergeTmdbMeta(base: TmdbMeta, patch: Partial<TmdbMeta>): TmdbMeta {
  const merged: TmdbMeta = { ...base };
  for (const key of [
    "title",
    "originalTitle",
    "year",
    "overview",
    "tagline",
    "runtime",
    "rating",
    "voteCount",
    "certification",
    "poster",
    "backdrop",
    "logo",
    "countries",
    "originalLanguage",
    "status",
  ] as const) {
    if (patch[key] !== undefined && (merged[key] === undefined || merged[key] === null)) {
      (merged as unknown as Record<string, unknown>)[key] = patch[key];
    }
  }
  if (!merged.title && patch.title) merged.title = patch.title;
  if ((!merged.genres.length || !merged.genres[0]) && patch.genres?.length)
    merged.genres = patch.genres;
  if (!merged.cast.length && patch.cast?.length) merged.cast = patch.cast;
  if (!merged.crew.length && patch.crew?.length) merged.crew = patch.crew;
  if (!merged.videos.length && patch.videos?.length) merged.videos = patch.videos;
  else if (patch.videos?.length) {
    merged.videos = rankVideos(dedupeVideos([...patch.videos, ...merged.videos]));
  }
  return merged;
}

/** Résultats de recherche TMDB (page Markdown publique). */
export function parseTmdbSearchMarkdown(
  text: string,
  media: TmdbMedia = "movie",
): TmdbSearchResult[] {
  const out: TmdbSearchResult[] = [];
  if (!text || looksLikeChallenge(text)) return out;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let lastPoster: string | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const poster =
      /!\[Image \d+:[^\]]*\]\((https:\/\/media\.themoviedb\.org\/t\/p\/[^)]+)\)/.exec(line)?.[1] ??
      /\((https:\/\/media\.themoviedb\.org\/t\/p\/[^)]+)\)/.exec(line)?.[1];
    if (poster) lastPoster = poster;
    const m =
      /^##\s+\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/(movie|tv)\/(\d+)-[^)]*\)\s*(.*)$/.exec(
        line.trim(),
      );
    if (!m) continue;
    if (m[2] !== media) continue;
    let title = cleanText(m[1]);
    let originalTitle: string | undefined;
    const orig = /^(.*)\s+\(([^()]+)\)$/.exec(title);
    if (orig) {
      title = orig[1].trim();
      originalTitle = orig[2].trim();
    }
    const date = cleanText(m[4]);
    const year = Number(/(?:19|20)\d{2}/.exec(date)?.[0] ?? "") || undefined;
    let overview: string | undefined;
    for (let k = i + 1; k < Math.min(lines.length, i + 8); k++) {
      const t = lines[k].trim();
      if (!t) continue;
      if (/^#/.test(t) || /^\[/.test(t)) break;
      overview = cleanText(t);
      break;
    }
    out.push({
      id: Number(m[3]),
      media,
      title,
      originalTitle,
      year,
      date: date || undefined,
      overview,
      poster: normalizeTmdbImage(lastPoster, "w342"),
    });
    lastPoster = undefined;
  }
  return out;
}

// ─────────────────────────── API officielle (si clé fournie) ───────────────────────────

interface TmdbAuth {
  headers: Record<string, string>;
  query?: Record<string, string>;
}

/**
 * Authentification TMDB. Le jeton d'accès en lecture (long, format JWT « eyJ… ») passe en
 * en-tête Bearer ; la clé API courte (32 caractères) passe en paramètre. Les deux sont
 * reconnus quelle que soit la variable où ils sont rangés.
 */
export function tmdbAuth(): TmdbAuth | null {
  const values = [process.env.TMDB_READ_ACCESS_TOKEN, process.env.TMDB_API_KEY]
    .map((v) => (v ?? "").trim())
    .filter(Boolean);
  const token = values.find((v) => v.startsWith("eyJ") || v.length > 60);
  if (token) return { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } };
  const key = values[0];
  if (key) return { headers: { Accept: "application/json" }, query: { api_key: key } };
  return null;
}

export function tmdbApiEnabled(): boolean {
  return tmdbAuth() !== null;
}

export async function tmdbApi<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T | null> {
  const auth = tmdbAuth();
  if (!auth) return null;
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries({ ...auth.query, ...params })) url.searchParams.set(k, v);
  try {
    const res = await fetch(url, {
      headers: auth.headers,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface ApiDetail {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  tagline?: string;
  genres?: { name?: string }[];
  runtime?: number;
  episode_run_time?: number[];
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  status?: string;
  original_language?: string;
  production_countries?: { name?: string }[];
  credits?: {
    cast?: { id?: number; name?: string; character?: string; profile_path?: string | null }[];
    crew?: { name?: string; job?: string }[];
  };
  videos?: {
    results?: {
      key?: string;
      name?: string;
      site?: string;
      type?: string;
      iso_639_1?: string;
      official?: boolean;
    }[];
  };
  images?: {
    logos?: {
      file_path?: string;
      iso_639_1?: string | null;
      vote_average?: number;
      width?: number;
      height?: number;
    }[];
  };
  created_by?: { name?: string }[];
}

function pickApiLogo(
  logos: NonNullable<NonNullable<ApiDetail["images"]>["logos"]>,
): string | undefined {
  const valid = logos.filter(
    (l) => l.file_path && IMAGE_FILE.test(l.file_path.split("/").pop() ?? ""),
  );
  if (!valid.length) return undefined;
  const score = (l: (typeof valid)[number]) => {
    const ratio = (l.width ?? 0) / Math.max(1, l.height ?? 1);
    let s = l.vote_average ?? 0;
    if (l.iso_639_1 === "fr") s += 100;
    else if (l.iso_639_1 === "en") s += 50;
    if (ratio >= 2 && ratio <= 12) s += 30;
    if ((l.width ?? 0) >= 600) s += 20;
    if (l.file_path?.endsWith(".svg")) s -= 25;
    return s;
  };
  valid.sort((a, b) => score(b) - score(a));
  const file = valid[0].file_path!;
  return normalizeTmdbImage(file, file.endsWith(".svg") ? "original" : "w780");
}

function mapApiVideo(
  v: NonNullable<NonNullable<ApiDetail["videos"]>["results"]>[number],
): TmdbVideo | null {
  const key = v.key ?? "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(key)) return null;
  const title = cleanText(v.name ?? "Bande-annonce");
  let lang: TmdbVideoLang = detectVideoLang(title);
  if (lang === "AUTRE") lang = v.iso_639_1 === "fr" ? "VF" : "VO";
  return {
    key,
    title,
    lang,
    type: mapVideoType(v.type),
    site: v.site ?? "YouTube",
    official: v.official,
  };
}

async function fetchTmdbFromApi(media: TmdbMedia, id: number): Promise<TmdbMeta | null> {
  const data = await tmdbApi<ApiDetail>(`/${media}/${id}`, {
    language: "fr-FR",
    append_to_response: "credits,videos,images",
    include_image_language: "fr,en,null",
    // Sans ce filtre l'API ne renvoie que les vidéos de la langue demandée : on garde VF puis VO.
    include_video_language: "fr,en,null",
  });
  if (!data) return null;
  const date = media === "movie" ? data.release_date : data.first_air_date;
  const year = Number(date?.slice(0, 4)) || undefined;
  const directorJobs = new Set(["Director", "Screenplay", "Writer", "Novel", "Creator", "Story"]);
  const crew: TmdbCrew[] = [];
  if (media === "tv") {
    for (const person of data.created_by ?? []) {
      if (person.name) crew.push({ name: person.name, job: "Création" });
    }
  }
  for (const member of data.credits?.crew ?? []) {
    if (!member.name || !member.job || !directorJobs.has(member.job)) continue;
    if (crew.some((c) => c.name === member.name && c.job === member.job)) continue;
    if (crew.length < 8) crew.push({ name: member.name, job: member.job });
  }
  const videos = (data.videos?.results ?? [])
    .map((v) => (v.site && !/youtube/i.test(v.site) ? null : mapApiVideo(v)))
    .filter((v): v is TmdbVideo => !!v);
  const cast: TmdbCast[] = (data.credits?.cast ?? [])
    .slice(0, 12)
    .map((c) => ({
      id: c.id,
      name: c.name ?? "",
      character: c.character || undefined,
      profile: normalizeTmdbImage(c.profile_path, "w185"),
    }))
    .filter((c) => c.name);
  const runtime =
    media === "movie"
      ? data.runtime || undefined
      : data.episode_run_time?.find((n) => n > 0) || undefined;
  const meta: TmdbMeta = {
    id: data.id ?? id,
    media,
    title: data.title ?? data.name ?? undefined,
    originalTitle: data.original_title ?? data.original_name ?? undefined,
    year,
    overview: data.overview || undefined,
    tagline: data.tagline || undefined,
    genres: (data.genres ?? []).map((g) => g.name).filter((n): n is string => !!n),
    runtime,
    rating: data.vote_average || undefined,
    voteCount: data.vote_count || undefined,
    poster: normalizeTmdbImage(data.poster_path, "w500"),
    backdrop: normalizeTmdbImage(data.backdrop_path, "w1280"),
    logo: data.images?.logos ? pickApiLogo(data.images.logos) : undefined,
    cast,
    crew,
    videos: rankVideos(dedupeVideos(videos)),
    countries: (data.production_countries ?? []).map((c) => c.name).filter((n): n is string => !!n),
    originalLanguage: data.original_language || undefined,
    status: data.status || undefined,
  };
  return meta;
}

// ─────────────────────────── Accès public + cache ───────────────────────────

const TTL_DAY = 24 * 60 * 60_000;

async function fetchTmdbFromWeb(media: TmdbMedia, id: number): Promise<TmdbMeta | null> {
  const page = `https://www.themoviedb.org/${media}/${id}?language=fr-FR`;
  const [html, markdown] = await Promise.all([
    fetchJina(page, { format: "html", timeoutMs: 20_000, retries: 0 }),
    fetchJina(page, { format: "markdown", timeoutMs: 24_000, retries: 1 }),
  ]);
  let meta: TmdbMeta | null = null;
  if (markdown) {
    const parsed = parseTmdbMarkdown(markdown.text, media, id);
    if (parsed.title || parsed.overview || parsed.poster || parsed.cast.length) meta = parsed;
  }
  if (html) {
    const parsed = parseTmdbHtml(html.text, media, id);
    if (parsed.title || parsed.overview || parsed.poster || parsed.rating) {
      meta = meta ? mergeTmdbMeta(meta, parsed) : parsed;
    }
  }
  return meta;
}

export async function getTmdbMeta(media: TmdbMedia, id: number): Promise<TmdbMeta | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  return cached<TmdbMeta | null>(
    `tmdb:meta3:${media}:${id}`,
    (value) => (value ? TTL_DAY : 15 * 60_000),
    async () => {
      if (tmdbApiEnabled()) {
        const api = await fetchTmdbFromApi(media, id).catch(() => null);
        if (api && (api.title || api.overview || api.poster)) return api;
      }
      return fetchTmdbFromWeb(media, id);
    },
  );
}

export async function searchTmdb(
  query: string,
  media: TmdbMedia = "movie",
  year?: number,
): Promise<TmdbSearchResult[]> {
  const q = query.trim().slice(0, 120);
  if (q.length < 2) return [];
  return cached<TmdbSearchResult[]>(
    `tmdb:search:${media}:${q.toLowerCase()}:${year ?? ""}`,
    TTL_DAY,
    async () => {
      if (tmdbApiEnabled()) {
        const params: Record<string, string> = {
          query: q,
          language: "fr-FR",
          include_adult: "false",
        };
        if (year) {
          if (media === "movie") params.year = String(year);
          else params.first_air_date_year = String(year);
        }
        const data = await tmdbApi<{
          results?: {
            id?: number;
            title?: string;
            name?: string;
            original_title?: string;
            original_name?: string;
            release_date?: string;
            first_air_date?: string;
            overview?: string;
            poster_path?: string | null;
          }[];
        }>(`/search/${media}`, params);
        if (data?.results?.length) {
          return data.results
            .filter((r) => Number.isInteger(r.id))
            .map((r) => ({
              id: r.id!,
              media,
              title: r.title ?? r.name ?? "",
              originalTitle: r.original_title ?? r.original_name ?? undefined,
              year: Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4)) || undefined,
              date: r.release_date ?? r.first_air_date ?? undefined,
              overview: r.overview || undefined,
              poster: normalizeTmdbImage(r.poster_path, "w342"),
            }))
            .filter((r) => r.title);
        }
      }
      const url = `https://www.themoviedb.org/search/${media}?query=${encodeURIComponent(q)}&language=fr-FR`;
      const res = await fetchJina(url, { format: "markdown", timeoutMs: 20_000, retries: 1 });
      return res ? parseTmdbSearchMarkdown(res.text, media) : [];
    },
  );
}

/** Choisit le meilleur résultat de recherche pour un titre + année (ou `null`). */
export function pickTmdbMatch(
  results: TmdbSearchResult[],
  title: string,
  year?: number,
): TmdbSearchResult | null {
  const wanted = normTitle(title);
  if (!wanted || !results.length) return null;
  let best: { result: TmdbSearchResult; score: number } | null = null;
  for (const [index, result] of results.entries()) {
    const names = [result.title, result.originalTitle].filter(Boolean).map((n) => normTitle(n!));
    let score = 0;
    if (names.some((n) => n === wanted)) score += 40;
    else if (names.some((n) => n.includes(wanted) || wanted.includes(n))) score += 20;
    else {
      const tokens = wanted.split(" ").filter((t) => t.length > 1);
      if (tokens.length && names.some((n) => tokens.every((t) => n.split(" ").includes(t))))
        score += 10;
    }
    if (score === 0) continue;
    if (year && result.year) {
      const diff = Math.abs(year - result.year);
      if (diff === 0) score += 25;
      else if (diff === 1) score += 12;
      else if (diff <= 2) score += 2;
      else score -= 10;
    }
    score -= index * 0.5;
    if (!best || score > best.score) best = { result, score };
  }
  return best?.result ?? null;
}

export async function resolveTmdbId(input: {
  tmdbId?: number;
  title?: string;
  year?: number;
  media: TmdbMedia;
}): Promise<number | null> {
  if (input.tmdbId && Number.isInteger(input.tmdbId) && input.tmdbId > 0) return input.tmdbId;
  if (!input.title) return null;
  const results = await searchTmdb(input.title, input.media, input.year);
  const match = pickTmdbMatch(results, input.title, input.year);
  return match?.id ?? null;
}

export async function getTmdbExtras(input: {
  tmdbId?: number;
  type?: TmdbMedia;
  title?: string;
  year?: number;
}): Promise<TmdbExtras> {
  const media: TmdbMedia = input.type === "movie" ? "movie" : "tv";
  const id = await resolveTmdbId({
    tmdbId: input.tmdbId,
    title: input.title,
    year: input.year,
    media,
  });
  if (!id) return { tmdbId: null, meta: null, logo: null };
  if (tmdbApiEnabled()) {
    const meta = await getTmdbMeta(media, id).catch(() => null);
    return { tmdbId: id, meta, logo: meta?.logo ?? null };
  }
  const { getTitleLogo } = await import("./logos");
  const [meta, scrapedLogo] = await Promise.all([
    getTmdbMeta(media, id).catch(() => null),
    getTitleLogo(id, media).catch(() => null),
  ]);
  const logo = meta?.logo ?? scrapedLogo;
  if (meta && logo && !meta.logo) meta.logo = logo;
  return { tmdbId: id, meta, logo };
}

/* ─────────── Fiche personne : biographie et filmographie ─────────── */

const PERSON_CREDIT =
  /(?:(\d{4})|—)\s*\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/(movie|tv)\/(\d+)[^)]*\)(?:\[(\d+)\s+épisodes?\]\([^)]*\))?\s*(?:incarnant\s+([\s\S]*?))?(?=\s*(?:\d{4}|—)\s*\[|$)/g;

function isSelfRole(role: string | undefined): boolean {
  return (
    !role ||
    /^(?:self|himself|herself|elle-même|lui-même)\b/i.test(role) ||
    /^\(?archive footage\)?$/i.test(role)
  );
}

/** Écarte les apparitions « en son nom » (talk-shows, making-of) sauf si c'est tout ce qu'il y a. */
export function keepActingCredits(credits: TmdbPersonCredit[]): TmdbPersonCredit[] {
  const real = credits.filter((c) => !isSelfRole(c.role) || c.voice);
  return real.length >= 4 ? real : credits;
}

/** Parse la page Markdown TMDB d'une personne. Fonction pure, testable hors-ligne. */
export function parseTmdbPersonMarkdown(text: string, id = 0): TmdbPerson {
  const person: TmdbPerson = { id, name: "", credits: [] };
  person.name = cleanText(/^Title:\s*(.+)$/m.exec(text)?.[1] ?? "");
  const photo = /!\[Image \d+:[^\]]*\]\((https?:\/\/[^)]+)\)/.exec(text)?.[1];
  person.photo = normalizeTmdbImage(photo, "w500");
  const field = (label: string) =>
    cleanText(new RegExp(`\\*\\*${label}\\*\\*\\s*([^\\n]+)`).exec(text)?.[1] ?? "") || undefined;
  person.department = field("Célèbre pour");
  person.birthday = field("Date de naissance");
  person.deathday = field("Date de décès");
  person.birthplace = field("Lieu de naissance");

  const lines = text.split("\n");
  const bioIdx = lines.findIndex((l) => /^###\s+Biographie/.test(l.trim()));
  if (bioIdx < 0) return person;
  const bioParas: string[] = [];
  let i = bioIdx + 1;
  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^###\s+/.test(line) || /^(?:—|\d{4})\s*\[/.test(line)) break;
    if (!line) continue;
    const clean = cleanText(line.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"));
    // La page répète la biographie : on s'arrête au premier doublon.
    if (bioParas.includes(clean)) break;
    bioParas.push(clean);
  }
  person.bio = bioParas.join("\n\n") || undefined;

  const seen = new Set<string>();
  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^###\s+/.test(line)) break;
    if (!/^(?:—|\d{4})\s*\[/.test(line)) continue;
    for (const m of line.matchAll(PERSON_CREDIT)) {
      const year = m[1] ? Number(m[1]) : undefined;
      if (!year) continue; // projets sans date : pas encore sortis
      const media: TmdbMedia = m[3] === "tv" ? "tv" : "movie";
      const cid = Number(m[4]);
      const key = `${media}:${cid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const role = m[6] ? cleanText(m[6]) : undefined;
      person.credits.push({
        id: cid,
        media,
        title: cleanText(m[2]),
        year,
        role,
        voice: isVoiceRole(role),
        episodes: m[5] ? Number(m[5]) : undefined,
      });
    }
  }
  person.credits = keepActingCredits(person.credits);
  return person;
}

interface ApiPerson {
  id?: number;
  name?: string;
  biography?: string;
  birthday?: string | null;
  deathday?: string | null;
  place_of_birth?: string | null;
  known_for_department?: string;
  profile_path?: string | null;
  combined_credits?: {
    cast?: {
      id?: number;
      media_type?: string;
      title?: string;
      name?: string;
      character?: string;
      release_date?: string;
      first_air_date?: string;
      poster_path?: string | null;
      vote_count?: number;
      episode_count?: number;
      genre_ids?: number[];
    }[];
  };
}

async function fetchPersonFromApi(id: number): Promise<TmdbPerson | null> {
  const data = await tmdbApi<ApiPerson>(`/person/${id}`, {
    language: "fr-FR",
    append_to_response: "combined_credits",
  });
  if (!data?.name) return null;
  // Talk-shows (10767), actualités (10763), télé-réalité (10764) : apparitions en son nom, pas des rôles.
  const noise = new Set([10767, 10763, 10764]);
  const credits: TmdbPersonCredit[] = [];
  const seen = new Set<string>();
  for (const c of data.combined_credits?.cast ?? []) {
    if ((c.media_type !== "movie" && c.media_type !== "tv") || !c.id) continue;
    if (c.genre_ids?.some((g) => noise.has(g))) continue;
    const media: TmdbMedia = c.media_type;
    const title = c.title ?? c.name;
    if (!title) continue;
    const key = `${media}:${c.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const role = c.character ? cleanText(c.character) : undefined;
    credits.push({
      id: c.id,
      media,
      title,
      year:
        Number((media === "movie" ? c.release_date : c.first_air_date)?.slice(0, 4)) || undefined,
      role,
      voice: isVoiceRole(role),
      poster: normalizeTmdbImage(c.poster_path, "w342"),
      episodes: c.episode_count || undefined,
      votes: c.vote_count || 0,
    });
  }
  return {
    id,
    name: data.name,
    photo: normalizeTmdbImage(data.profile_path, "w500"),
    bio: data.biography?.trim() || undefined,
    birthday: data.birthday || undefined,
    deathday: data.deathday || undefined,
    birthplace: data.place_of_birth || undefined,
    department: data.known_for_department || undefined,
    credits: keepActingCredits(credits),
  };
}

export async function getTmdbPerson(id: number): Promise<TmdbPerson | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  return cached<TmdbPerson | null>(
    `tmdb:person2:${id}`,
    (value) => (value ? TTL_DAY : 15 * 60_000),
    async () => {
      if (tmdbApiEnabled()) {
        const api = await fetchPersonFromApi(id).catch(() => null);
        if (api) return api;
      }
      const res = await fetchJina(`https://www.themoviedb.org/person/${id}?language=fr-FR`, {
        format: "markdown",
        timeoutMs: 40_000,
        retries: 1,
      }).catch(() => null);
      const text = res?.text;
      if (!text) return null;
      const person = parseTmdbPersonMarkdown(text, id);
      return person.name ? person : null;
    },
  );
}
