export function formatTime(seconds?: number): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

export function hashHue(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) hash = (hash * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(hash) % 360;
}

export interface ParsedEpisodeId {
  /** Identifiant composite du titre (`provider:externalId`). */
  slug: string;
  base: string;
  lang: "vostfr" | "vf";
  index: number;
}

/** `mv|<titre encodé>|<saison encodée>|<vostfr|vf>|<numéro>` */
export function makeEpisodeId(slug: string, base: string, lang: "vostfr" | "vf", index: number) {
  return `mv|${encodeURIComponent(slug)}|${encodeURIComponent(base)}|${lang}|${index}`;
}

export function parseEpisodeId(id: string): ParsedEpisodeId | null {
  const parts = id.split("|");
  if (parts.length !== 5 || parts[0] !== "mv") return null;
  const lang = parts[3];
  const index = Number(parts[4]);
  if ((lang !== "vostfr" && lang !== "vf") || !Number.isInteger(index) || index < 1) return null;
  try {
    return {
      slug: decodeURIComponent(parts[1]),
      base: decodeURIComponent(parts[2]),
      lang,
      index,
    };
  } catch {
    return null;
  }
}

/** Lien de téléchargement direct (le serveur relaie le meilleur MP4 en pièce jointe). */
export function downloadHref(
  id: string,
  season: string,
  episode: number,
  lang: "sub" | "dub",
  title?: string,
): string {
  const q = new URLSearchParams({
    id,
    season,
    episode: String(episode),
    lang,
    ...(title ? { title } : {}),
  });
  return `/api/download?${q.toString()}`;
}

/** Format d'affichage d'une saison : « Film », « Saison 1 », « Saison 1 · VOSTFR »… */
export function seasonLabel(base: string, label?: string): string {
  if (/^(film|movie)$/i.test(base)) return label || "Film";
  if (/^saison\s*\d+/i.test(label ?? "")) return label!;
  const m = /(\d+)/.exec(base);
  return label || (m ? `Saison ${Number(m[1])}` : base.replace(/[-_]/g, " "));
}
