import { useState } from "react";
import { posterTitleSize } from "@/lib/title-size";
import { imageUrl } from "@/lib/image-url";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, Download, Heart, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LampionLoading } from "@/components/empty-state";
import { fetchScans, fetchTitle } from "@/lib/anime/functions";
import { readingKey, useLibraryStore, type WatchProgress } from "@/lib/anime/library-store";
import { downloadHref, makeEpisodeId, parseEpisodeId, seasonLabel } from "@/lib/anime/format";
import { seenIndex } from "@/lib/anime/progress";
import { LangToggle } from "@/components/lang-toggle";
import { useEpisodeLang } from "@/lib/anime/lang";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/lib/use-hydrated";
import { StatusPicker } from "@/components/status-picker";
import { Chip } from "@/components/ui/chip";
import { AnimeCard } from "@/components/anime-card";
import type { Episode, Lang } from "@/lib/anime/types";

export const Route = createFileRoute("/title/$id")({
  validateSearch: (search: Record<string, unknown>): { title?: string; season?: string } => ({
    title: typeof search.title === "string" ? search.title : undefined,
    season: typeof search.season === "string" ? search.season : undefined,
  }),
  component: TitlePage,
});

function TitlePage() {
  const { id } = Route.useParams();
  const { title: hint, season: seasonParam } = Route.useSearch();
  const navigate = Route.useNavigate();

  const details = useQuery({
    queryKey: ["title", id, hint],
    queryFn: () => fetchTitle({ data: { id, title: hint || undefined } }),
  });

  const seasons = details.data?.seasons ?? [];
  const season = seasons.find((s) => s.base === seasonParam) ?? seasons[0];
  const isScan = season?.kind === "scan";

  const scans = useQuery({
    queryKey: ["scans", id, season?.base],
    queryFn: () => fetchScans({ data: { id, base: season!.base } }),
    enabled: Boolean(season) && isScan,
  });

  const episodes: Episode[] = (() => {
    if (!season || isScan || season.episodes <= 0) return [];
    const count = Math.min(season.episodes, 2000);
    const langs = season.langs.length ? season.langs : ["sub", "dub"];
    return Array.from({ length: count }, (_, i) => {
      const n = i + 1;
      return {
        id: makeEpisodeId(id, season.base, "vostfr", n),
        number: n,
        label: String(n),
        title: seasonLabel(season.base, season.label),
        sub: langs.some((l) => /^(sub|vostfr|vo)$/i.test(l)),
        dub: langs.some((l) => /^(dub|vf|vf1|vf2)$/i.test(l)),
      };
    });
  })();

  const { lang, list, available } = useEpisodeLang(episodes);
  const setLang = useLibraryStore((s) => s.setLang);
  const favorite = useLibraryStore((s) => Boolean(s.favorites[id]));
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const progress = useLibraryStore((s) => s.progress);
  const reading = useLibraryStore((s) => s.reading);
  const hydrated = useHydrated();
  const [expanded, setExpanded] = useState(false);

  if (details.isLoading) {
    return (
      <div className="space-y-4 px-[var(--gutter)] py-8">
        <LampionLoading text="Lampion ouvre la fiche…" />
        <Skeleton className="h-64 w-full rounded-card" />
        <Skeleton className="h-8 w-72" />
      </div>
    );
  }
  if (details.isError || !details.data) {
    return (
      <div className="px-[var(--gutter)] py-8">
        <p className="font-medium">Titre introuvable</p>
        <p className="mt-1 text-sm text-muted">
          {details.error instanceof Error ? details.error.message : "Réessaie dans un instant."}
        </p>
        <Button className="mt-4" onClick={() => void details.refetch()}>
          Réessayer
        </Button>
      </div>
    );
  }

  const data = details.data.item;
  const description = details.data.description;
  const last = hydrated
    ? Object.values(progress).reduce<WatchProgress | undefined>(
        (best, p) => (p.slug === id && (!best || p.updatedAt > best.updatedAt) ? p : best),
        undefined,
      )
    : undefined;
  const lastParsed = last ? parseEpisodeId(last.episodeId) : null;
  const lastSeason = lastParsed ? seasons.find((s) => s.base === lastParsed.base) : undefined;
  const seen = season && hydrated ? seenIndex(progress, id, season.base) : 0;
  const read = hydrated && season ? reading[readingKey(id, season.base)] : undefined;
  const first = list[0];
  const scanTarget = isScan
    ? { chapter: read?.chapter ?? scans.data?.chapters[0]?.number }
    : null;
  const playTarget = isScan
    ? null
    : last
      ? {
          id: last.episodeId,
          lang: last.lang,
          text: `Reprendre ${lastSeason ? `${lastSeason.label} · ` : ""}Ép. ${parseEpisodeId(last.episodeId)?.index ?? ""}`,
        }
      : first
        ? {
            id: makeEpisodeId(id, season!.base, lang === "dub" ? "vf" : "vostfr", 1),
            lang,
            text: "Regarder",
          }
        : null;

  return (
    <div>
      <div
        data-bleed
        className="relative isolate flex min-h-[78svh] flex-col justify-end overflow-hidden max-md:-mt-[calc(var(--nav-h)+env(safe-area-inset-top))]"
      >
        <img
          src={imageUrl(data.banner || data.image)}
          alt=""
          referrerPolicy="no-referrer"
          className={cn(
            "absolute inset-0 -z-20 size-full object-cover",
            data.banner && data.banner !== data.image
              ? "object-top opacity-90"
              : "scale-110 opacity-60 blur-[6px]",
          )}
        />
        <div className="absolute inset-0 -z-10 poster-scrim" />
        <div className="grid items-end gap-8 px-[var(--gutter)] pt-28 pb-10 md:grid-cols-[minmax(0,1fr)_minmax(300px,460px)] md:gap-16 md:pb-14">
          <div className="min-w-0">
            <p className="mb-2 text-[14px] font-medium text-white/75">
              {[data.kind === "movie" ? "Film" : data.kind === "anime" ? "Anime" : "Série", data.year, data.source]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {data.logo ? (
              <>
                <h1 className="sr-only">{data.title}</h1>
                <img
                  src={data.logo}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="max-h-[clamp(72px,10vw,160px)] max-w-full object-contain object-left drop-shadow-[0_8px_32px_rgba(0,0,0,0.8)]"
                />
              </>
            ) : (
              <h1 className={cn("display-title text-white", posterTitleSize(data.title))}>
                {data.title}
              </h1>
            )}
          </div>
          <div className="min-w-0">
            {description ? (
              <>
                <p className={cn("max-w-2xl text-[15px] leading-relaxed text-white/85", !expanded && "line-clamp-4")}>
                  {description}
                </p>
                {description.length > 180 ? (
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="mt-1 min-h-11 text-[14px] font-medium text-accent"
                  >
                    {expanded ? "Réduire" : "Lire la suite"}
                  </button>
                ) : null}
              </>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {scanTarget?.chapter != null && season ? (
                <Button asChild>
                  <Link to="/read" search={{ id, base: season.base, chapter: scanTarget.chapter }}>
                    <Play className="size-4 fill-current" />
                    {read ? `Reprendre le chapitre ${read.chapter}` : "Lire le premier chapitre"}
                  </Link>
                </Button>
              ) : null}
              {playTarget ? (
                <Button asChild>
                  <Link to="/watch" search={{ id: playTarget.id, lang: playTarget.lang }}>
                    <Play className="size-4 fill-current" />
                    {playTarget.text}
                  </Link>
                </Button>
              ) : null}
              {season && !isScan ? (
                <Button asChild variant="subtle">
                  <a
                    href={downloadHref(
                      id,
                      season.base,
                      lastParsed?.index ?? 1,
                      last?.lang ?? lang,
                      data.title,
                    )}
                    download
                  >
                    <Download className="size-4" />
                    Télécharger
                  </a>
                </Button>
              ) : null}
              <Button
                variant={hydrated && favorite ? "accent" : "subtle"}
                onClick={() =>
                  toggleFavorite({
                    slug: id,
                    title: data.title,
                    image: data.image,
                    banner: data.banner,
                    source: data.source,
                  })
                }
              >
                <Heart className={cn("size-4", hydrated && favorite && "fill-current")} />
                {hydrated && favorite ? "Dans les favoris" : "Ajouter aux favoris"}
              </Button>
              {!isScan ? (
                <LangToggle lang={lang} onChange={setLang} available={available} />
              ) : null}
            </div>
            {hydrated && favorite ? (
              <div className="mt-3">
                <StatusPicker slug={id} />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="px-[var(--gutter)] py-8">
        {seasons.length > 1 ? (
          <div className="mb-5 flex flex-wrap gap-2">
            {seasons.map((s) => (
              <Chip
                key={s.base}
                active={s.base === season?.base}
                onClick={() => void navigate({ search: { season: s.base }, replace: true })}
              >
                {seasonLabel(s.base, s.label)}
              </Chip>
            ))}
          </div>
        ) : null}

        {!seasons.length ? (
          <p className="text-sm text-muted">Aucun épisode publié pour le moment</p>
        ) : null}

        {isScan ? (
          <div>
            {scans.isLoading ? <Skeleton className="h-40 w-full rounded-card" /> : null}
            {scans.isError ? <p className="text-sm text-muted">Scans indisponibles</p> : null}
            {scans.data && !scans.data.chapters.length ? (
              <p className="text-sm text-muted">Aucun chapitre publié pour le moment</p>
            ) : null}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2">
              {scans.data?.chapters.map((c) => (
                <Link
                  key={c.number}
                  to="/read"
                  search={{ id, base: season!.base, chapter: c.number }}
                  className="chip px-0 tabular-nums"
                  data-tone={
                    read?.chapter === c.number
                      ? "scan"
                      : read && c.number < read.max
                        ? "seen"
                        : undefined
                  }
                >
                  {c.number}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {!isScan && season && season.episodes <= 0 ? (
          <p className="text-sm text-muted">
            Le nombre d’épisodes n’est pas annoncé par cette source ; ouvre le lecteur pour tenter
            l’épisode 1.
          </p>
        ) : null}

        {!isScan && list.length ? (
          <ul className="grid grid-cols-[minmax(0,1fr)] border-t border-border md:grid-cols-2 md:gap-x-12">
            {list.map((ep) => {
              const p = hydrated ? progress[ep.id] : undefined;
              const isSeen = hydrated && ep.number < seen;
              const isLast = hydrated && last?.episodeId === ep.id;
              return (
                <li key={ep.id} className="flex items-center border-b border-border pr-2">
                  <Link
                    to="/watch"
                    search={{ id: ep.id, lang }}
                    className="flex min-h-[84px] min-w-0 flex-1 items-center gap-5 py-2 transition-colors hover:bg-fill-soft active:bg-fill"
                  >
                    <span className="w-[3ch] text-right text-[2rem] leading-none font-semibold tabular-nums text-subtle [font-stretch:78%] [font-family:var(--font-display)]">
                      {ep.label}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-medium">{ep.title}</span>
                      {p && p.duration > 0 && p.time < p.duration * 0.95 ? (
                        <span className="mt-2 block h-[5px] w-full max-w-48 overflow-hidden rounded-full bg-fill-hover">
                          <span
                            className="block h-full bg-accent"
                            style={{ width: `${Math.min(100, (p.time / p.duration) * 100)}%` }}
                          />
                        </span>
                      ) : null}
                    </span>
                    {isLast ? (
                      <span className="rounded-full bg-accent px-2.5 py-0.5 text-[12px] font-medium text-accent-fg">
                        En cours
                      </span>
                    ) : isSeen ? (
                      <Check className="size-5 text-success" aria-label="Vu" />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}

        {details.data.siblings.length > 1 ? (
          <section className="mt-12 space-y-4">
            <h2 className="section-title">Sources alternatives</h2>
            <p className="text-sm text-muted">
              Ce titre a été retrouvé sur plusieurs sites : les lecteurs sont essayés les uns après
              les autres dans le lecteur.
            </p>
            <div className="flex flex-wrap gap-2">
              {details.data.siblings.map((s) => (
                <Link
                  key={s.id}
                  to="/title/$id"
                  params={{ id: s.id }}
                  search={{ title: s.title }}
                  className="chip"
                >
                  {s.providerName}
                </Link>
              ))}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4 pt-2">
              {details.data.siblings
                .filter((s) => s.id !== id)
                .slice(0, 8)
                .map((s) => (
                  <AnimeCard
                    key={s.id}
                    fluid
                    anime={{
                      slug: s.id,
                      title: s.title,
                      image: s.image,
                      banner: s.banner,
                      source: s.provider,
                      caption: s.providerName,
                    }}
                  />
                ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

export type { Lang };
