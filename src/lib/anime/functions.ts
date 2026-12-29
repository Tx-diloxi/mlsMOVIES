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
    tmdbId: item.tmdbId,
    caption: item.year ? String(item.year) : undefined,
  };
}

export const fetchHome = createServerFn({ method: "GET" }).handler(async () => {
  await requireAccess();
  const [{ getCatalogue }, { getTv }] = await Promise.all([
    import("@/lib/sources/aggregate"),
    import("@/lib/sources/tv"),
  ]);
  const [cat, tv] = await Promise.all([getCatalogue({ page: 1 }), getTv()]);
  const items = cat.items;
  // Les logos et métadonnées TMDB sont chargés à la demande côté client (fetchTmdbExtras)
  // pour ne jamais bloquer l'accueil sur un scrape externe.
  const sections = [
    { id: "trending", title: "À la une", items: items.slice(0, 20).map((i) => toCard(i)) },
    {
      id: "movies",
      title: "Films",
      items: items
        .filter((i) => i.kind === "movie")
        .slice(0, 20)
        .map((i) => toCard(i)),
    },
    {
      id: "series",
      title: "Séries",
      items: items
        .filter((i) => i.kind === "series")
        .slice(0, 20)
        .map((i) => toCard(i)),
    },
    {
      id: "animes",
      title: "Animes",
      items: items
        .filter((i) => i.kind === "anime")
        .slice(0, 20)
        .map((i) => toCard(i)),
    },
  ].filter((s) => s.items.length > 0);
  return { sections, tv };
});

export const fetchTmdbExtras = createServerFn({ method: "GET" })
  .validator(
    (data: { tmdbId?: number; type?: "movie" | "tv"; title?: string; year?: number }) => data,
  )
  .handler(async ({ data }) => {
    await requireAccess();
    const { getTmdbExtras } = await import("@/lib/sources/tmdb");
    return getTmdbExtras(data);
  });

export const fetchTrending = createServerFn({ method: "GET" }).handler(async () => {
  await requireAccess();
  const { getTmdbTrending } = await import("@/lib/sources/tmdb-discover");
  return getTmdbTrending();
});

export const searchPeople = createServerFn({ method: "GET" })
  .validator((data: { query: string }) => data)
  .handler(async ({ data }) => {
    await requireAccess();
    const { searchTmdbPeople } = await import("@/lib/sources/tmdb-discover");
    return searchTmdbPeople(data.query);
  });

export const fetchRatings = createServerFn({ method: "GET" })
  .validator((data: { tmdbId: number; type: "movie" | "tv" }) => data)
  .handler(async ({ data }) => {
    await requireAccess();
    const { getTitleRatings } = await import("@/lib/sources/ratings");
    return getTitleRatings(data.type, data.tmdbId);
  });

export const fetchTmdbPerson = createServerFn({ method: "GET" })
  .validator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await requireAccess();
    const { getTmdbPerson } = await import("@/lib/sources/tmdb");
    return getTmdbPerson(data.id);
  });

export const fetchCatalogue = createServerFn({ method: "GET" })
  .validator(
    (data: { page: number; kind?: "movie" | "series" | "anime" | "scan"; source?: string }) => data,
  )
  .handler(async ({ data }): Promise<CataloguePage> => {
    await requireAccess();
    const { getCatalogue } = await import("@/lib/sources/aggregate");
    const res = await getCatalogue({ page: data.page, kind: data.kind, source: data.source });
    return { items: res.items.map((i) => toCard(i)), page: res.page, hasMore: res.hasMore };
  });

export const fetchSearch = createServerFn({ method: "GET" })
  .validator(
    (data: { query: string; kind?: "movie" | "series" | "anime" | "scan"; source?: string }) =>
      data,
  )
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
    let id = data.id;
    // Titre venu de TMDB (tendances, filmographie) : on le retrouve dans le catalogue des sources,
    // puis la page remplace l'adresse par celle de la vraie fiche.
    const { parseTmdbRef } = await import("@/lib/sources/tmdb-shared");
    const ref = parseTmdbRef(id);
    if (ref) {
      const { resolveTmdbRef } = await import("@/lib/sources/tmdb-discover");
      const real = await resolveTmdbRef(id, data.title);
      if (!real) return null;
      id = real;
    }
    const res = await getTitle(id, data.title);
    if (!res) return null;
    const item = toCard(res);
    // L'identifiant TMDB est déjà connu par le lien : pas besoin de le rechercher par titre.
    if (ref && !item.tmdbId) item.tmdbId = ref.id;
    return {
      item,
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
  .validator(
    (data: { id: string; season: string; episode: number; lang: Lang; title?: string }) => data,
  )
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

export const fetchSources = createServerFn({ method: "GET" }).handler(
  async (): Promise<SourceStatus[]> => {
    await requireAccess();
    const { getSourceHealth } = await import("@/lib/sources/aggregate");
    return getSourceHealth();
  },
);

export const fetchHealth = createServerFn({ method: "GET" })
  .validator((data: { wait: boolean }) => data)
  .handler(async ({ data }): Promise<HealthReport | null> => {
    await requireAccess();
    const { getHealth } = await import("./health.server");
    return getHealth(data.wait);
  });

export type { HealthReport, TvChannel };
