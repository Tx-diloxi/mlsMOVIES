import { cached } from "./cache";
import { isPublicHttp, USER_AGENT, withTimeout } from "./http";

/** TV en direct : playlists M3U publiques (les mêmes que Xstream), sans base de données. */
export interface ParsedChannel {
  name: string;
  url: string;
  logo?: string;
  group?: string;
  tvgId?: string;
}

export interface TvStatus {
  id: string;
  name: string;
  url: string;
  count: number;
  error?: string;
}

export const DEFAULT_PLAYLISTS = [
  {
    id: "iptv-fr",
    name: "iptv-org · France",
    url: "https://iptv-org.github.io/iptv/countries/fr.m3u",
  },
  {
    id: "iptv-fra",
    name: "iptv-org · Français",
    url: "https://iptv-org.github.io/iptv/languages/fra.m3u",
  },
  {
    id: "freetv-fr",
    name: "Free-TV · France",
    url: "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_france.m3u8",
  },
];

const CATEGORY_FR: Record<string, string> = {
  general: "Généraliste",
  entertainment: "Divertissement",
  news: "Infos",
  sports: "Sport",
  sport: "Sport",
  kids: "Jeunesse",
  movies: "Films",
  music: "Musique",
  documentary: "Documentaires",
  culture: "Culture",
  series: "Séries",
  animation: "Animation",
  religious: "Religion",
  lifestyle: "Lifestyle",
  education: "Éducation",
  science: "Sciences",
  weather: "Météo",
  shop: "Boutique",
  cooking: "Cuisine",
  comedy: "Humour",
  business: "Économie",
  travel: "Voyage",
  outdoor: "Nature",
  family: "Famille",
  classic: "Classiques",
  public: "Service public",
  legislative: "Politique",
  relax: "Détente",
  interactive: "Interactif",
  auto: "Auto",
};

export function categoryOf(raw?: string): string {
  const first = (raw ?? "").split(/[;,]/)[0].trim();
  if (!first || /^undefined$/i.test(first)) return "Autres";
  return CATEGORY_FR[first.toLowerCase()] ?? first;
}

/** Lit une playlist M3U ; écarte les chaînes exigeant Referer/User-Agent spécifiques. */
export function parseM3u(text: string): ParsedChannel[] {
  const out: ParsedChannel[] = [];
  let cur: Omit<ParsedChannel, "url"> | null = null;
  let needsHeaders = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      const m = /^#EXTINF:\S*\s*((?:[\w-]+="[^"]*"\s*)*),(.*)$/.exec(line);
      const attrs: Record<string, string> = {};
      for (const a of (m?.[1] ?? "").matchAll(/([\w-]+)="([^"]*)"/g))
        attrs[a[1].toLowerCase()] = a[2];
      const name = (m?.[2] ?? "").trim();
      cur = name
        ? {
            name,
            logo: attrs["tvg-logo"] || undefined,
            group: categoryOf(attrs["group-title"]),
            tvgId: attrs["tvg-id"] || undefined,
          }
        : null;
      needsHeaders = false;
    } else if (/^#EXT(VLCOPT|HTTP)/i.test(line)) {
      if (/referrer|referer|user-agent|cookie/i.test(line)) needsHeaders = true;
    } else if (!line.startsWith("#") && cur) {
      if (/^https?:\/\//i.test(line) && isPublicHttp(line) && !needsHeaders)
        out.push({ ...cur, url: line });
      cur = null;
    }
  }
  return out;
}

export interface TvData {
  channels: ParsedChannel[];
  categories: string[];
  playlists: TvStatus[];
}

/** Importe les playlists en parallèle, déduplique par URL, met en cache 30 min. */
export async function getTv(): Promise<TvData> {
  return cached("tv:channels", 30 * 60_000, async () => {
    const settled = await Promise.all(
      DEFAULT_PLAYLISTS.map(async (pl) => {
        try {
          const res = await withTimeout(
            fetch(pl.url, { headers: { "User-Agent": USER_AGENT }, redirect: "follow" }),
            20000,
          );
          if (!res.ok) return { pl, channels: [] as ParsedChannel[], error: `HTTP ${res.status}` };
          const parsed = parseM3u((await res.text()).slice(0, 8_000_000));
          return {
            pl,
            channels: parsed,
            error: parsed.length ? undefined : "Aucune chaîne lisible",
          };
        } catch (e) {
          return { pl, channels: [] as ParsedChannel[], error: (e as Error).message.slice(0, 120) };
        }
      }),
    );
    // L'ordre des playlists fait foi : une même chaîne n'est prise qu'une fois.
    const channels = [
      ...new Map(settled.flatMap((s) => s.channels).map((c) => [c.url, c])).values(),
    ];
    return {
      channels,
      categories: [...new Set(channels.map((c) => c.group ?? "Autres"))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
      playlists: settled.map((s) => ({
        id: s.pl.id,
        name: s.pl.name,
        url: s.pl.url,
        count: s.channels.length,
        error: s.error,
      })),
    };
  });
}

/** Contrôle ponctuel d'une chaîne (HLS : doit commencer par #EXTM3U). */
export async function probeChannel(url: string): Promise<boolean> {
  if (!isPublicHttp(url)) return false;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return false;
    const hls = /\.m3u8(\?|$)/i.test(url) || /mpegurl/i.test(res.headers.get("content-type") ?? "");
    if (!hls) {
      await res.body?.cancel().catch(() => undefined);
      return true;
    }
    const reader = res.body?.getReader();
    const chunk = reader ? (await reader.read()).value : undefined;
    await reader?.cancel().catch(() => undefined);
    return !!chunk && new TextDecoder().decode(chunk.slice(0, 512)).includes("#EXTM3U");
  } catch {
    return false;
  }
}
