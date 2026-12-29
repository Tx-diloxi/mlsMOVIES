import { useEffect, useState } from "react";
import { posterTitleSize } from "@/lib/title-size";
import { imageUrl } from "@/lib/image-url";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Download, Film, Heart, Play, Star } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageLoader } from "@/components/empty-state";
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
import { ProgressBar } from "@/components/ui/progress-bar";
import { PersonTile } from "@/components/person-tile";
import { AnimeCard } from "@/components/anime-card";
import { TrailerModal } from "@/components/trailer-modal";
import {
  ratingLabel,
  runtimeLabel,
  tmdbMediaFor,
  useTitleRatings,
  useTmdbExtras,
} from "@/lib/anime/use-tmdb";
import {
  bestTrailer,
  formatRating,
  isTmdbRef,
  RATING_SOURCES,
  ratingTone,
  type ExternalRating,
} from "@/lib/sources/tmdb-shared";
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
  const [expanded, setExpanded] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);

  const queryClient = useQueryClient();
  const fromTmdb = isTmdbRef(id);
  const details = useQuery({
    queryKey: ["title", id, hint],
    queryFn: () => fetchTitle({ data: { id, title: hint || undefined } }),
  });

  // Un titre ouvert depuis TMDB (tendances, filmographie) prend l'adresse de sa vraie fiche.
  const resolvedSlug = details.data?.item.slug;
  useEffect(() => {
    if (!fromTmdb || !resolvedSlug || resolvedSlug === id || !details.data) return;
    const title = details.data.item.title;
    // La fiche est déjà chargée : on la donne à la nouvelle adresse pour ne pas la recharger.
    queryClient.setQueryData(["title", resolvedSlug, title], details.data);
    void navigate({
      to: "/title/$id",
      params: { id: resolvedSlug },
      search: { title },
      replace: true,
    });
  }, [fromTmdb, resolvedSlug, id, navigate, details.data, queryClient]);

  const media = tmdbMediaFor(details.data?.item.kind);

  const tmdb = useTmdbExtras({
    tmdbId: details.data?.item.tmdbId,
    type: media,
    title: details.data?.item.title ?? hint,
    year: details.data?.item.year,
    enabled: Boolean(details.data),
  });

  // Les notes partent dès que l'identifiant TMDB est connu, sans attendre les métadonnées.
  const ratings = useTitleRatings(details.data?.item.tmdbId ?? tmdb.data?.tmdbId, media);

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

  if (details.isLoading) {
    return <PageLoader text="Lampion ouvre la fiche…" />;
  }
  if (details.isError || !details.data) {
    return (
      <div className="px-[var(--gutter)] py-10">
        <div className="card max-w-xl px-6 py-8 md:px-10">
          <p className="section-title">
            {fromTmdb ? "Pas encore disponible" : "Titre introuvable"}
          </p>
          <p className="mt-2 text-[15px] text-muted">
            {fromTmdb
              ? `${hint || "Ce titre"} n'est proposé par aucune source pour le moment.`
              : details.error instanceof Error
                ? details.error.message
                : "Réessaie dans un instant."}
          </p>
          <Button variant="accent" className="mt-5" onClick={() => void details.refetch()}>
            Réessayer
          </Button>
        </div>
      </div>
    );
  }

  const data = details.data.item;
  const meta = tmdb.data?.meta ?? null;
  const logo = tmdb.data?.logo ?? data.logo ?? undefined;
  const description = meta?.overview?.trim() || details.data.description;
  const backdropSrc = meta?.backdrop || data.banner || data.image;
  const hasRealBackdrop =
    Boolean(meta?.backdrop) || Boolean(data.banner && data.banner !== data.image);
  const best = meta?.videos?.length ? bestTrailer(meta.videos) : undefined;
  const rating = ratingLabel(meta?.rating);
  const runtime = runtimeLabel(meta?.runtime);
  const kindLabel = data.kind === "movie" ? "Film" : data.kind === "anime" ? "Anime" : "Série";
  const year = meta?.year ?? data.year;
  const genres = meta?.genres ?? [];
  const directors = unique(
    (meta?.crew ?? [])
      .filter((c) => /director|creator|création|réalisation/i.test(c.job))
      .map((c) => c.name),
  );
  const writers = unique(
    (meta?.crew ?? [])
      .filter((c) => /screenplay|writer|scénario|scenario|story/i.test(c.job))
      .map((c) => c.name),
  );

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
  const scanTarget = isScan ? { chapter: read?.chapter ?? scans.data?.chapters[0]?.number } : null;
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

  const sheet: { label: string; value: string }[] = [
    meta?.originalTitle && meta.originalTitle !== data.title
      ? { label: "Titre original", value: meta.originalTitle }
      : null,
    directors.length ? { label: "Réalisation", value: directors.join(", ") } : null,
    writers.length ? { label: "Scénario", value: writers.join(", ") } : null,
    genres.length ? { label: "Genres", value: genres.join(", ") } : null,
    runtime ? { label: "Durée", value: runtime } : null,
    meta?.certification ? { label: "Public", value: meta.certification } : null,
    meta?.countries?.length ? { label: "Pays", value: meta.countries.join(", ") } : null,
    meta?.status ? { label: "Statut", value: meta.status } : null,
  ].filter((row): row is { label: string; value: string } => Boolean(row));

  return (
    <div>
      <header
        data-bleed
        className="relative isolate flex min-h-[76svh] flex-col justify-end overflow-hidden max-md:-mt-[calc(var(--nav-h)+env(safe-area-inset-top))] md:min-h-[88svh]"
      >
        <img
          src={imageUrl(backdropSrc)}
          alt=""
          referrerPolicy="no-referrer"
          className={cn(
            "absolute inset-0 -z-20 size-full object-cover",
            hasRealBackdrop ? "object-top" : "scale-110 opacity-70 blur-[10px]",
          )}
        />
        <div className="hero-scrim absolute inset-0 -z-10" />

        <div className="media-context relative mx-auto w-full max-w-[1440px] px-[var(--gutter)] pt-32 pb-10 md:pt-44 md:pb-14">
          <div className="min-w-0 max-w-3xl">
            <p className="eyebrow mb-4 flex flex-wrap items-center gap-2">
              <span className="inline-block size-1.5 rounded-full bg-accent" />
              {kindLabel}
              {data.source ? <span className="text-fg/50">· {data.source}</span> : null}
            </p>
            {logo ? (
              <>
                <h1 className="sr-only">{data.title}</h1>
                <img
                  src={imageUrl(logo)}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="max-h-[clamp(64px,9vw,136px)] max-w-full object-contain object-left"
                />
              </>
            ) : (
              <h1
                className={cn("leading-[0.88] text-balance text-fg", posterTitleSize(data.title))}
              >
                {data.title}
              </h1>
            )}

            <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[15px] text-fg/80">
              {meta?.certification ? (
                <span className="inline-flex h-6 items-center rounded-[5px] px-1.5 text-[12px] font-semibold text-fg/90 ring-1 ring-fg/45">
                  {meta.certification}
                </span>
              ) : null}
              {[genres.slice(0, 2).join(", "), year ? String(year) : "", runtime]
                .filter(Boolean)
                .map((value, i) => (
                  <span key={`${value}-${i}`} className="flex items-center gap-2.5">
                    {i > 0 ? <span className="text-fg/35">·</span> : null}
                    <span>{value}</span>
                  </span>
                ))}
              {rating ? (
                <span className="flex items-center gap-1.5">
                  <span className="text-fg/35">·</span>
                  <Star className="size-3.5 fill-current" />
                  <span className="tabular-nums">{rating}</span>
                </span>
              ) : null}
            </p>

            {meta?.tagline ? (
              <p className="mt-4 max-w-2xl text-[17px] leading-snug text-fg/70">
                « {meta.tagline} »
              </p>
            ) : null}

            {description ? (
              <div className="mt-4 max-w-2xl">
                <p
                  className={cn(
                    "text-[15px] leading-relaxed text-fg/85 sm:text-[16px]",
                    !expanded && "line-clamp-4",
                  )}
                >
                  {description}
                </p>
                {description.length > 220 ? (
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="mt-1 inline-flex min-h-11 items-center text-[14px] font-medium text-accent transition-colors hover:text-accent-hover"
                  >
                    {expanded ? "Réduire" : "Lire la suite"}
                  </button>
                ) : null}
              </div>
            ) : null}

            {ratings.data?.length ? <RatingStrip ratings={ratings.data} /> : null}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {scanTarget?.chapter != null && season ? (
                <Link
                  to="/read"
                  search={{ id, base: season.base, chapter: scanTarget.chapter }}
                  className={buttonVariants({ variant: "accent" })}
                >
                  <Play className="size-[18px] fill-current" />
                  {read ? `Reprendre le chapitre ${read.chapter}` : "Lire le premier chapitre"}
                </Link>
              ) : null}
              {playTarget ? (
                <Link
                  to="/watch"
                  search={{ id: playTarget.id, lang: playTarget.lang }}
                  className={buttonVariants({ variant: "accent" })}
                >
                  <Play className="size-[18px] fill-current" />
                  {playTarget.text}
                </Link>
              ) : null}
              {best ? (
                <Button variant="subtle" size="lg" onClick={() => setTrailerOpen(true)}>
                  <Film className="size-[18px]" />
                  Bande-annonce
                </Button>
              ) : null}
              {season && !isScan ? (
                <Button asChild variant="subtle" size="lg">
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
                    <Download className="size-[18px]" />
                    Télécharger
                  </a>
                </Button>
              ) : null}
              <Button
                size="lg"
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
                <Heart className={cn("size-[18px]", hydrated && favorite && "fill-current")} />
                <span className="max-sm:sr-only">
                  {hydrated && favorite ? "Dans les favoris" : "Ajouter aux favoris"}
                </span>
              </Button>
            </div>

            {!isScan || available.sub || available.dub ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {!isScan ? (
                  <LangToggle lang={lang} onChange={setLang} available={available} />
                ) : null}
                {hydrated && favorite ? <StatusPicker slug={id} /> : null}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-14 px-[var(--gutter)] py-10 md:py-14">
        <section aria-label="Programme">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="section-title">
                {isScan ? "Chapitres" : "Épisodes"}
                {season ? (
                  <span className="ml-3 align-middle text-[16px] font-normal text-muted [font-family:var(--font-sans)]">
                    {seasonLabel(season.base, season.label)}
                  </span>
                ) : null}
              </h2>
            </div>
            {seasons.length > 1 ? (
              <div className="flex max-w-full flex-wrap gap-2" role="group" aria-label="Saisons">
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
          </div>

          {!seasons.length ? (
            <p className="text-[15px] text-muted">Aucun épisode publié pour le moment</p>
          ) : null}

          {isScan ? (
            <div>
              {scans.isLoading ? (
                <Skeleton className="skeleton-shine h-40 w-full rounded-card" />
              ) : null}
              {scans.isError ? <p className="text-sm text-muted">Scans indisponibles</p> : null}
              {scans.data && !scans.data.chapters.length ? (
                <p className="text-sm text-muted">Aucun chapitre publié pour le moment</p>
              ) : null}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2.5">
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
            <div className="card-soft p-5 text-sm text-muted">
              Le nombre d’épisodes n’est pas annoncé par cette source ; ouvre le lecteur pour tenter
              l’épisode 1.
            </div>
          ) : null}

          {!isScan && list.length ? (
            <ul className="stagger grid grid-cols-[minmax(0,1fr)] gap-2.5 md:grid-cols-2 md:gap-3">
              {list.map((ep, i) => {
                const p = hydrated ? progress[ep.id] : undefined;
                const isSeen = hydrated && ep.number < seen;
                const isLast = hydrated && last?.episodeId === ep.id;
                const ratio =
                  p && p.duration > 0 && p.time < p.duration * 0.95 ? p.time / p.duration : 0;
                return (
                  <li key={ep.id} style={{ "--i": i } as React.CSSProperties}>
                    <Link
                      to="/watch"
                      search={{ id: ep.id, lang }}
                      className="card-soft group flex min-h-[78px] min-w-0 items-center gap-4 px-4 py-3 sm:gap-5 sm:px-5"
                    >
                      <span className="w-[2.4ch] shrink-0 text-right text-[2rem] leading-none font-semibold tabular-nums text-subtle transition-colors group-hover:text-accent [font-family:var(--font-display)] [font-stretch:78%]">
                        {ep.label}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-medium">{ep.title}</span>
                        <span className="mt-0.5 block truncate text-[13px] text-muted">
                          {lang === "dub" ? "VF" : "VOSTFR"}
                          {p && p.duration > 0 ? ` · ${Math.round(ratio * 100)} %` : ""}
                        </span>
                        {ratio > 0 ? (
                          <ProgressBar
                            ratio={ratio}
                            className="mt-2 h-[5px] w-full max-w-48 rounded-full"
                          />
                        ) : null}
                      </span>
                      {isLast ? (
                        <span className="shrink-0 rounded-full bg-accent px-3 py-1 text-[12px] font-medium text-accent-fg">
                          En cours
                        </span>
                      ) : isSeen ? (
                        <Check className="size-5 shrink-0 text-success" aria-label="Vu" />
                      ) : (
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-fg transition-colors group-hover:bg-accent group-hover:text-accent-fg">
                          <Play className="ml-0.5 size-4 fill-current" />
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>

        {meta && meta.cast.length ? (
          <section aria-labelledby="cast-title">
            <h2 id="cast-title" className="section-title mb-5">
              Distribution
            </h2>
            <ul className="-mx-1 flex gap-5 overflow-x-auto px-1 pt-1 pb-3 [scrollbar-width:none] sm:gap-7 [&::-webkit-scrollbar]:hidden">
              {meta.cast.map((person, i) => (
                <PersonTile
                  key={`${person.name}-${i}`}
                  id={person.id}
                  name={person.name}
                  photo={person.profile}
                  subtitle={person.character}
                />
              ))}
            </ul>
          </section>
        ) : null}

        {sheet.length ? (
          <section aria-labelledby="info-title">
            <h2 id="info-title" className="section-title mb-4">
              Informations
            </h2>
            <dl className="grid gap-x-12 sm:grid-cols-2">
              {sheet.map((row) => (
                <div
                  key={row.label}
                  className="flex min-w-0 items-baseline justify-between gap-6 border-b border-border py-3.5"
                >
                  <dt className="shrink-0 text-[15px] text-muted">{row.label}</dt>
                  <dd className="min-w-0 text-right text-[15px] font-medium break-words">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {details.data.siblings.length > 1 ? (
          <section className="space-y-5">
            <h2 className="section-title">Autres sources</h2>
            <p className="max-w-2xl text-[14px] text-muted">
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
            <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-4 pt-2 sm:grid-cols-[repeat(auto-fill,minmax(156px,1fr))]">
              {details.data.siblings
                .filter((s) => s.id !== id)
                .slice(0, 8)
                .map((s, i) => (
                  <div key={s.id} style={{ "--i": i } as React.CSSProperties}>
                    <AnimeCard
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
                  </div>
                ))}
            </div>
          </section>
        ) : null}

        {!meta && details.data.seasons.length ? (
          <div className="flex items-center gap-2 text-[13px] text-subtle">
            <Clock className="size-3.5" />
            Métadonnées enrichies indisponibles pour le moment.
          </div>
        ) : null}
      </div>

      <TrailerModal
        open={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        videos={meta?.videos ?? []}
        title={data.title}
      />
    </div>
  );
}

/** Pastilles des notes externes, comme Lume et mlsTV : point de verdict, note, source. */
function RatingStrip({ ratings }: { ratings: ExternalRating[] }) {
  return (
    <ul className="mt-5 flex flex-wrap gap-2" aria-label="Notes">
      {ratings.map((r) => {
        const tone = ratingTone(r);
        const label = RATING_SOURCES[r.source].label;
        const inner = (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "size-2.5 shrink-0 rounded-full",
                tone === "good" ? "bg-success" : tone === "mixed" ? "bg-warning" : "bg-fg/40",
              )}
            />
            <span className="flex flex-col leading-tight">
              <span className="text-[15px] font-semibold tabular-nums">{formatRating(r)}</span>
              <span className="text-[11px] text-muted">{label}</span>
            </span>
          </>
        );
        const cls =
          "flex min-h-11 items-center gap-2.5 rounded-full bg-fill px-4 py-1.5 backdrop-blur-md transition-colors duration-[var(--motion-quick)]";
        return (
          <li key={r.source}>
            {r.url ? (
              <a
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className={cn(cls, "hover:bg-fill-hover")}
                aria-label={`${label} : ${formatRating(r)}${r.votes ? `, ${r.votes.toLocaleString("fr-FR")} votes` : ""}`}
              >
                {inner}
              </a>
            ) : (
              <span className={cls}>{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export type { Lang };
