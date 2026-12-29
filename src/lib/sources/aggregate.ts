import { cached, cachedValues } from "./cache";
import { extractDirect } from "./extract";
import { getText, isDeadLink, isPublicHttp, withTimeout } from "./http";
import { normTitle, yearFrom } from "./normalize";
import { providers } from "./providers/registry";
import type { Kind, Lang, Provider, ProviderItem, ProviderStream } from "./providers/types";

export type Ref = { provider: string; externalId: string };

export interface CatalogItem {
  /** Identifiant URL-safe du titre : `provider:externalId` avec `/` et `%` échappés. */
  id: string;
  provider: string;
  providerName: string;
  externalId: string;
  title: string;
  year?: number;
  kind: Kind;
  /** Identifiant TMDB, quand une source le fournit (permet de récupérer le logo de l'affiche). */
  tmdbId?: number;
  image: string;
  banner: string;
  url?: string;
  /** Sources du même titre trouvées sur d'autres sites. */
  sources: Ref[];
}

export interface StreamResult extends ProviderStream {
  provider: string;
  providerName: string;
  /** Libellé affiché dans le sélecteur : « Mewdew · host.mp4 ». */
  label: string;
}

const PROVIDER_BY_ID = new Map(providers.map((p) => [p.id, p]));
const PRIORITY = [
  "mewdew",
  "lilystream",
  "anime-sama",
  "metaflix",
  "cpasmieux",
  "streamflix",
  "zenix",
  "fluxora",
  "webflix",
];

const priorityOf = (id: string) => {
  const i = PRIORITY.indexOf(id);
  return i < 0 ? 100 : i;
};

/** Échappe `/` et `%` pour pouvoir glisser l'identifiant dans un segment d'URL. */
export function encodeRef({ provider, externalId }: Ref): string {
  return `${provider}:${externalId.replace(/%/g, "~0").replace(/\//g, "~1")}`;
}

export function decodeRef(id: string): Ref | null {
  const i = id.indexOf(":");
  if (i < 1) return null;
  const provider = id.slice(0, i);
  if (!PROVIDER_BY_ID.has(provider)) return null;
  const externalId = id
    .slice(i + 1)
    .replace(/~1/g, "/")
    .replace(/~0/g, "%");
  return externalId ? { provider, externalId } : null;
}

const nameOf = (provider: string) => PROVIDER_BY_ID.get(provider)?.name ?? provider;
const playable = (p?: Provider) => !!p && p.enabled && !p.metadataOnly && !!p.streams;

interface TaggedItem extends ProviderItem {
  provider: string;
  /** Rang dans le catalogue de la source (les catalogues « tendances » sont ordonnés). */
  rank: number;
  at: number;
}

/** Regroupe les entrées de tous les sites par titre normalisé + année, et garde la meilleure fiche. */
function merge(items: TaggedItem[], limit = 160): CatalogItem[] {
  const groups = new Map<string, TaggedItem[]>();
  for (const item of items) {
    const key = normTitle(item.title);
    if (!key) continue;
    const year = item.year ?? yearFrom(item.title);
    const k = `${key}|${year ?? ""}`;
    const group = groups.get(k) ?? [];
    group.push(item);
    groups.set(k, group);
  }

  // Les sites qui n'indiquent pas l'année rejoignent le groupe de même titre s'il est unique.
  const noYear = [...groups.entries()].filter(([k]) => k.endsWith("|"));
  for (const [k, rows] of noYear) {
    const titleKey = k.slice(0, -1);
    const matches = [...groups.entries()].filter(
      ([ok]) => ok !== k && ok.startsWith(`${titleKey}|`),
    );
    if (matches.length === 1) {
      matches[0][1].push(...rows);
      groups.delete(k);
    }
  }

  const out: { item: CatalogItem; rank: number }[] = [];
  for (const rows of groups.values()) {
    const score = (x: TaggedItem) =>
      (x.banner ? 2 : 0) + (x.image ? 2 : 0) + (x.tmdbId ? 1 : 0) + (x.year ? 1 : 0);
    rows.sort((a, b) => {
      const pa = (playable(PROVIDER_BY_ID.get(a.provider)) ? 0 : 10) + priorityOf(a.provider);
      const pb = (playable(PROVIDER_BY_ID.get(b.provider)) ? 0 : 10) + priorityOf(b.provider);
      return score(b) - score(a) || pa - pb || b.at - a.at;
    });
    const best = rows[0];
    const banner = rows.find((r) => r.banner)?.banner ?? best.banner ?? "";
    const image = rows.find((r) => r.image)?.image ?? best.image ?? "";
    const sources: Ref[] = [];
    for (const r of rows) {
      const ref = { provider: r.provider, externalId: r.externalId };
      if (!sources.some((s) => s.provider === ref.provider && s.externalId === ref.externalId))
        sources.push(ref);
    }
    out.push({
      item: {
        id: encodeRef({ provider: best.provider, externalId: best.externalId }),
        provider: best.provider,
        providerName: nameOf(best.provider),
        externalId: best.externalId,
        title: best.title,
        year: best.year ?? yearFrom(best.title),
        kind: best.kind,
        tmdbId: rows.find((r) => Number.isInteger(r.tmdbId))?.tmdbId,
        image,
        banner,
        url: best.url,
        sources,
      },
      rank: Math.min(...rows.map((r) => r.rank)),
    });
  }

  // Les titres présents sur plusieurs sites, puis l'ordre « tendances » des sources, passent devant.
  return out
    .sort(
      (a, b) =>
        b.item.sources.length - a.item.sources.length ||
        a.rank - b.rank ||
        a.item.title.localeCompare(b.item.title, "fr"),
    )
    .slice(0, limit)
    .map((x) => x.item);
}

const tag = (provider: string, items: ProviderItem[]): TaggedItem[] =>
  items.map((i, rank) => ({ ...i, provider, rank, at: Date.now() }));

async function ask<T>(work: () => Promise<T>, ms = 12000): Promise<T | null> {
  try {
    return await withTimeout(work(), ms);
  } catch {
    return null;
  }
}

export interface CatalogueQuery {
  kind?: Kind;
  page?: number;
  source?: string;
}

/** Catalogue agrégé (ou limité à une source) ; page par page, avec cache serveur. */
export async function getCatalogue({ kind, page = 1, source }: CatalogueQuery = {}): Promise<{
  items: CatalogItem[];
  page: number;
  hasMore: boolean;
  providers: { id: string; name: string; count: number; error?: boolean }[];
}> {
  const n = Math.max(1, Math.min(500, Math.floor(page) || 1));
  const key = `catalogue:${kind ?? "all"}:${n}:${source ?? "all"}`;
  return cached(key, 8 * 60_000, async () => {
    const list = source
      ? providers.filter((p) => p.id === source && p.enabled && p.catalogue)
      : providers.filter((p) => p.enabled && p.catalogue);
    const settled = await Promise.all(
      list.map(async (p) => {
        const res = await ask(() => p.catalogue!(n), 15000);
        const items = (res?.items ?? []).filter((i) => !kind || i.kind === kind);
        return {
          id: p.id,
          name: p.name,
          items,
          hasMore: res?.hasMore ?? false,
          error: res === null,
        };
      }),
    );
    const all = settled.flatMap((s) => tag(s.id, s.items));
    return {
      items: merge(all),
      page: n,
      hasMore: settled.some((s) => s.hasMore),
      providers: settled.map((s) => ({
        id: s.id,
        name: s.name,
        count: s.items.length,
        error: s.error,
      })),
    };
  });
}

/** Recherche parallèle sur les sites qui exposent search(). */
export async function searchAll(
  query: string,
  opts: { kind?: Kind; source?: string } = {},
): Promise<{
  items: CatalogItem[];
  query: string;
  providers: { id: string; name: string; count: number; error?: boolean }[];
}> {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return { items: [], query: q, providers: [] };
  const key = `search:${q.toLowerCase()}:${opts.kind ?? "all"}:${opts.source ?? "all"}`;
  return cached(key, 10 * 60_000, async () => {
    const list = opts.source
      ? providers.filter((p) => p.id === opts.source && p.enabled && p.search)
      : providers.filter((p) => p.enabled && p.search);
    const settled = await Promise.all(
      list.map(async (p) => {
        const res = await ask(() => p.search!(q), 12000);
        const items = (res ?? []).filter((i) => !opts.kind || i.kind === opts.kind);
        return { id: p.id, name: p.name, items, error: res === null };
      }),
    );
    const norm = normTitle(q);
    const tokens = norm.split(" ").filter((t) => t.length > 1);
    // Certains sites renvoient leur page 1 quand la recherche ne match pas : on ne garde que les
    // titres qui contiennent réellement la requête (ou tous ses mots significatifs).
    const relevant = (title: string) => {
      const t = normTitle(title);
      return (
        t.includes(norm) ||
        (tokens.length > 0 && tokens.every((word) => t.split(" ").includes(word)))
      );
    };
    const tagged = settled.flatMap((s) =>
      tag(
        s.id,
        s.items.filter((i) => relevant(i.title)),
      ),
    );
    return {
      items: merge(tagged),
      query: q,
      providers: settled.map((s) => ({
        id: s.id,
        name: s.name,
        count: s.items.length,
        error: s.error,
      })),
    };
  });
}

/** Identifiant TMDB déduit de l'identifiant propre à certaines sources (`m-123`, `movie/123`…). */
export function inferTmdbId(e: string): number | undefined {
  const m = /^[ms]-(\d{1,9})$/.exec(e) ?? /^(?:movie|tv)\/(\d{1,9})$/.exec(e);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

export interface SeasonInfo {
  base: string;
  label: string;
  kind: "video" | "scan";
  langs: string[];
  episodes: number;
}

export interface TitleInfo extends CatalogItem {
  description: string;
  seasons: SeasonInfo[];
  /** Autres fiches du même titre, pour choisir une source ou compléter les épisodes. */
  siblings: CatalogItem[];
}

/** Rapproche un titre avec les résultats de recherche/catalogue déjà en cache. */
function cachedSiblings(title: string, year?: number): CatalogItem[] {
  const norm = normTitle(title);
  const seen = new Set<string>();
  const out: CatalogItem[] = [];
  for (const value of [
    ...cachedValues<{ items?: CatalogItem[] }>("catalogue:"),
    ...cachedValues<{ items?: CatalogItem[] }>("search:"),
  ]) {
    for (const item of value?.items ?? []) {
      if (normTitle(item.title) !== norm) continue;
      if (year && item.year && Math.abs(item.year - year) > 1) continue;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

/** Fiche d'un titre : description, saisons, nombre d'épisodes et sources alternatives. */
export async function getTitle(id: string, hintTitle?: string): Promise<TitleInfo | null> {
  const ref = decodeRef(id);
  if (!ref) return null;
  const p = PROVIDER_BY_ID.get(ref.provider);
  if (!p?.enabled || !p.details) return null;

  return cached(`title:${id}`, 30 * 60_000, async () => {
    const details = await ask(() => p.details!(ref.externalId), 15000);
    if (!details) return null;
    const seasons: SeasonInfo[] = await Promise.all(
      details.seasons.map(async (s) => ({
        ...s,
        episodes:
          s.kind === "scan" || !p.episodeCount
            ? 0
            : ((await ask(() => p.episodeCount!(ref.externalId, s.base), 10000)) ?? 0),
      })),
    );
    const fromCache = cachedSiblings(hintTitle ?? "");
    const tmdbId =
      details.tmdbId ??
      inferTmdbId(ref.externalId) ??
      fromCache.find((x) => x.id === id && Number.isInteger(x.tmdbId))?.tmdbId ??
      fromCache.find((x) => Number.isInteger(x.tmdbId))?.tmdbId;
    const primary: CatalogItem = fromCache.find((x) => x.id === id) ?? {
      id,
      provider: ref.provider,
      providerName: nameOf(ref.provider),
      externalId: ref.externalId,
      title: hintTitle?.trim() || ref.externalId.replace(/[-_]/g, " "),
      kind: /^(film|movie)$/i.test(seasons[0]?.base ?? "")
        ? "movie"
        : p.id === "anime-sama"
          ? "anime"
          : "series",
      tmdbId,
      image: details.image ?? "",
      banner: details.banner ?? "",
      sources: [],
    };
    // Si le titre n'était pas en cache, on cherche ses autres sources sur les sites.
    let extra = fromCache.filter(
      (s) => s.id !== id && normTitle(s.title) === normTitle(primary.title),
    );
    if (!extra.length && hintTitle) {
      const found = await searchAll(hintTitle.slice(0, 60));
      extra = found.items.filter(
        (s) => s.id !== id && normTitle(s.title) === normTitle(primary.title),
      );
    }
    const siblings = [primary, ...extra].slice(0, 12);
    const sources: Ref[] = [];
    for (const s of siblings)
      for (const r of s.sources.length
        ? s.sources
        : [{ provider: s.provider, externalId: s.externalId }])
        if (!sources.some((x) => x.provider === r.provider && x.externalId === r.externalId))
          sources.push(r);

    return {
      ...primary,
      tmdbId: primary.tmdbId ?? tmdbId,
      description: details.description ?? "",
      seasons,
      image: primary.image || details.image || "",
      banner: primary.banner || details.banner || "",
      sources,
      siblings,
    };
  });
}

/** Adapte le numéro de saison d'un site à un autre (anime-sama utilise `saison1/vostfr`). */
function adaptSeason(providerId: string, season: string, kind: Kind): string {
  if (providerId === "anime-sama") return season;
  if (season === "film" || kind === "movie") return "film";
  const m = /(\d+)/.exec(season);
  return m ? String(Number(m[1])) : "1";
}

/** Résout les flux d'un épisode sur toutes les sources du titre, avec extraction des iframes. */
export async function getStreams(args: {
  id: string;
  season: string;
  episode: number;
  lang: Lang;
  title?: string;
}): Promise<{ streams: StreamResult[]; sources: Ref[]; cached: boolean }> {
  const ref = decodeRef(args.id);
  if (!ref) return { streams: [], sources: [], cached: false };
  const title = await getTitle(args.id, args.title);
  const refs: Ref[] = title?.sources.length
    ? title.sources
    : [{ provider: ref.provider, externalId: ref.externalId }];
  if (!refs.some((r) => r.provider === ref.provider && r.externalId === ref.externalId))
    refs.unshift(ref);

  return cached(
    `streams:${args.id}:${args.season}:${args.episode}:${args.lang}`,
    30 * 60_000,
    async () => {
      const settled = await Promise.all(
        refs.map(async (r) => {
          const p = PROVIDER_BY_ID.get(r.provider);
          if (!playable(p) || !p?.streams) return [] as ProviderStream[];
          const base = adaptSeason(r.provider, args.season, title?.kind ?? "series");
          const out = await ask(
            () => p.streams!(r.externalId, base, args.episode, args.lang),
            15000,
          );
          return (out ?? []).filter((s) => isPublicHttp(s.url) && !isDeadLink(s.url));
        }),
      );
      const rows: StreamResult[] = [];
      const seen = new Set<string>();
      for (const [i, list] of settled.entries()) {
        for (const s of list) {
          if (seen.has(s.url)) continue;
          seen.add(s.url);
          const provider = refs[i].provider;
          rows.push({
            ...s,
            provider,
            providerName: nameOf(provider),
            label: `${nameOf(provider)} · ${s.host}`,
          });
        }
      }

      // Sans flux direct, on ouvre les iframes d'hébergeurs pour en tirer un lien MP4/HLS.
      if (!rows.some((r) => r.kind !== "iframe")) {
        const iframes = [
          ...new Map(rows.filter((r) => r.kind === "iframe").map((r) => [r.url, r])).values(),
        ].slice(0, 12);
        const extracted = await Promise.all(
          iframes.map(async (r) => {
            const d = await ask(() => extractDirect(r.url, r.referer ?? ""), 8000);
            if (!d) return null;
            const host = new URL(d.url).hostname;
            return {
              ...d,
              lang: r.lang,
              provider: r.provider,
              providerName: r.providerName,
              host,
              label: `${r.providerName} · ${host}`,
            };
          }),
        );
        for (const d of extracted) {
          if (!d || seen.has(d.url)) continue;
          seen.add(d.url);
          rows.push(d);
        }
      }

      rows.sort((a, b) => (a.kind === "iframe" ? 1 : 0) - (b.kind === "iframe" ? 1 : 0));
      return { streams: rows, sources: refs, cached: false };
    },
  );
}

/** Chapitres de scans d'un titre (Anime-Sama). */
export async function getScanChapters(
  id: string,
  base: string,
): Promise<{
  sources: {
    provider: string;
    chapters: { number: number; pages: number; pageUrlTemplate: string }[];
  }[];
}> {
  const ref = decodeRef(id);
  if (!ref || !/^[a-z0-9_-]+$/i.test(base)) return { sources: [] };
  return cached(`scans:${id}:${base}`, 60 * 60_000, async () => {
    const p = PROVIDER_BY_ID.get(ref.provider);
    if (!p?.enabled || !p.scanChapters) return { sources: [] };
    const chapters = await ask(() => p.scanChapters!(ref.externalId, base), 15000);
    return { sources: chapters?.length ? [{ provider: p.id, chapters }] : [] };
  });
}

/** État des sources (pour /status). */
export async function getSourceHealth(): Promise<
  {
    id: string;
    name: string;
    url: string;
    enabled: boolean;
    metadataOnly: boolean;
    catalogue: boolean;
    search: boolean;
    streams: boolean;
    ok: boolean | null;
  }[]
> {
  return cached("health", 10 * 60_000, async () =>
    Promise.all(
      providers.map(async (p) => {
        const res = await ask(() => getText(p.baseUrl, p.baseUrl, 5000), 6000);
        return {
          id: p.id,
          name: p.name,
          url: p.baseUrl,
          enabled: p.enabled,
          metadataOnly: !!p.metadataOnly,
          catalogue: !!p.catalogue,
          search: !!p.search,
          streams: playable(p),
          ok: res ? res.status > 0 && res.status < 500 : false,
        };
      }),
    ),
  );
}

/** Liste des sources disponibles, pour les filtres de l'interface. */
export function listSources() {
  return providers.map((p) => ({
    id: p.id,
    name: p.name,
    url: p.baseUrl,
    enabled: p.enabled,
    metadataOnly: !!p.metadataOnly,
    catalogue: !!p.catalogue,
    search: !!p.search,
    streams: playable(p),
  }));
}
