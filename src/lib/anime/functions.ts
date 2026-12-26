import { createServerFn } from "@tanstack/react-start";
import type { CatalogItem, Ref, SeasonInfo } from "@/lib/sources/aggregate";
import type { TvData } from "@/lib/sources/tv";
import type { HealthReport } from "./health";
import type { AnimeCard, CataloguePage, Lang, StreamSource, TvChannel } from "./types";

function proxyFor(url: string, referer?: string): string {
  const r = referer && /^https:\/\//i.test(referer) ? referer : new URL(url).origin + "/";
  return `/api/proxy?u=${encodeURIComponent(url)}&r=${encodeURIComponent(r)}`;
}

/** Toutes les server functions exigent le code d'accès (la page /access gère l'UI). */
async function requireAccess() {
  const { hasServerFnAccess } = await import("@/lib/access.server");
  if (!hasServerFnAccess()) throw new Error("Accès requis");
}

export const fetchAccessState = createServerFn({ method: "GET" }).handler(async () => {
  const { hasServerFnAccess } = await import("@/lib/access.server");
  return { locked: true, authenticated: hasServerFnAccess() };
});

function toCard(item: CatalogItem, logo?: string): AnimeCard {
  return {
    slug: item.id,
    title: item.title,
    image: item.image,
    banner: item.banner || item.image,
    source: item.provider,
    year: item.year,
    kind: item.kind,
    logo,
    caption: item.year ? String(item.year) : undefined,
  };
}

/** Logo de l'affiche (TMDB) pour un titre, avec repli sur les sources alternatives. */
async function logoFor(item: { tmdbId?: number; kind: string }, siblings?: CatalogItem[]) {
  const id = item.tmdbId ?? siblings?.find((s) => Number.isInteger(s.tmdbId))?.tmdbId;
  if (!id) return undefined;
  const { getTitleLogo } = await import("@/lib/sources/logos");
  return (await getTitleLogo(id, item.kind === "movie" ? "movie" : "tv")) ?? undefined;
}

export const fetchHome = createServerFn({ method: "GET" }).handler(async () => {
  await requireAccess();
  const [{ getCatalogue }, { getTv }] = await Promise.all([
    import("@/lib/sources/aggregate"),
    import("@/lib/sources/tv"),
  ]);
  const [cat, tv] = await Promise.all([getCatalogue({ page: 1 }), getTv()]);
  const items = cat.items;
  // Logos de l'affiche pour les 6 cartes de la une (cache serveur 24 h, repli sur le texte si absent).
  const featuredItems = items.filter((i) => i.banner && i.banner !== i.image).slice(0, 6);
  const logoEntries = await Promise.all(
    featuredItems.map(async (i) => [i.id, await logoFor(i)] as const),
  );
  const logos = new Map(logoEntries);
  const sections = [
    { id: "trending", title: "À la une", items: items.slice(0, 20).map((i) => toCard(i, logos.get(i.id))) },
    { id: "movies", title: "Films", items: items.filter((i) => i.kind === "movie").slice(0, 20).map((i) => toCard(i)) },
    { id: "series", title: "Séries", items: items.filter((i) => i.kind === "series").slice(0, 20).map((i) => toCard(i)) },
    { id: "animes", title: "Animes", items: items.filter((i) => i.kind === "anime").slice(0, 20).map((i) => toCard(i)) },
  ].filter((s) => s.items.length > 0);
  return { sections, tv };
});

export const fetchCatalogue = createServerFn({ method: "GET" })
  .validator((data: { page: number; kind?: "movie" | "series" | "anime" | "scan"; source?: string }) => data)
  .handler(async ({ data }): Promise<CataloguePage> => {
  await requireAccess();
    const { getCatalogue } = await import("@/lib/sources/aggregate");
    const res = await getCatalogue({ page: data.page, kind: data.kind, source: data.source });
    return { items: res.items.map((i) => toCard(i)), page: res.page, hasMore: res.hasMore };
  });

export const fetchSearch = createServerFn({ method: "GET" })
  .validator((data: { query: string; kind?: "movie" | "series" | "anime" | "scan"; source?: string }) => data)
  .handler(async ({ data }) => {
  await requireAccess();
    const { searchAll } = await import("@/lib/sources/aggregate");
    const res = await searchAll(data.query, { kind: data.kind, source: data.source });
    return res.items.map((i) => toCard(i));
  });

export interface TitleData {
  item: AnimeCard;
  description: string;
  seasons: SeasonInfo[];
  siblings: CatalogItem[];
  sources: Ref[];
}

export const fetchTitle = createServerFn({ method: "GET" })
  .validator((data: { id: string; title?: string }) => data)
  .handler(async ({ data }): Promise<TitleData | null> => {
  await requireAccess();
    const { getTitle } = await import("@/lib/sources/aggregate");
    const res = await getTitle(data.id, data.title);
    if (!res) return null;
    return {
      item: toCard(res, await logoFor(res, res.siblings)),
      description: res.description,
      seasons: res.seasons,
      siblings: res.siblings,
      sources: res.sources,
    };
  });

export interface EpisodesData {
  seasons: SeasonInfo[];
}

/** Les saisons et le nombre d'épisodes viennent de la fiche du titre. */
export const fetchEpisodes = createServerFn({ method: "GET" })
  .validator((data: { id: string; title?: string }) => data)
  .handler(async ({ data }): Promise<EpisodesData> => {
  await requireAccess();
    const { getTitle } = await import("@/lib/sources/aggregate");
    const res = await getTitle(data.id, data.title);
    return { seasons: res?.seasons ?? [] };
  });

export const fetchStreams = createServerFn({ method: "GET" })
  .validator((data: { id: string; season: string; episode: number; lang: Lang; title?: string }) => data)
  .handler(async ({ data }): Promise<StreamSource[]> => {
  await requireAccess();
    const { getStreams } = await import("@/lib/sources/aggregate");
    const res = await getStreams(data);
    return res.streams.map((s) => ({
      kind: s.kind,
      url: s.kind === "iframe" ? s.url : proxyFor(s.url, s.referer),
      host: s.host,
      lang: s.lang,
      referer: s.referer,
      provider: s.provider,
      providerName: s.providerName,
      label: s.label,
    }));
  });

export const fetchScans = createServerFn({ method: "GET" })
  .validator((data: { id: string; base: string }) => data)
  .handler(async ({ data }) => {
  await requireAccess();
    const { getScanChapters } = await import("@/lib/sources/aggregate");
    const res = await getScanChapters(data.id, data.base);
    const source = res.sources[0];
    if (!source) return null;
    const chapters = source.chapters.map((c) => ({ number: c.number, pages: c.pages }));
    const first = source.chapters[0];
    const template = first
      ? first.pageUrlTemplate
          .replace(`/${first.number}/{n}`, "/{c}/{n}")
          .replace(`/${first.number}/`, "/{c}/")
      : "";
    const folder = first?.pageUrlTemplate
      ? new URL(first.pageUrlTemplate).pathname.split("/").slice(0, -2).join("/")
      : "";
    const name = folder.split("/").filter(Boolean).pop() ?? "";
    return {
      name,
      folder,
      chapters,
      pageUrlTemplate: template,
      provider: source.provider,
    };
  });

export const fetchTv = createServerFn({ method: "GET" }).handler(async (): Promise<TvData> => {
  await requireAccess();
  const { getTv } = await import("@/lib/sources/tv");
  return getTv();
});

export interface SourceStatus {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  metadataOnly: boolean;
  catalogue: boolean;
  search: boolean;
  streams: boolean;
  ok: boolean | null;
}

export const fetchSources = createServerFn({ method: "GET" }).handler(async (): Promise<SourceStatus[]> => {
  await requireAccess();
  const { getSourceHealth } = await import("@/lib/sources/aggregate");
  return getSourceHealth();
});

export const fetchHealth = createServerFn({ method: "GET" })
  .validator((data: { wait: boolean }) => data)
  .handler(async ({ data }): Promise<HealthReport | null> => {
  await requireAccess();
    const { getHealth } = await import("./health.server");
    return getHealth(data.wait);
  });

export type { HealthReport, TvChannel };
