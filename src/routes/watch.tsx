import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Download, Heart, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LangToggle } from "@/components/lang-toggle";
import { langLabel, resolveLang } from "@/lib/anime/lang";
import { VideoPlayer } from "@/components/video-player";
import { fetchStreams, fetchTitle } from "@/lib/anime/functions";
import { downloadHref, makeEpisodeId, parseEpisodeId, seasonLabel } from "@/lib/anime/format";
import { useLibraryStore } from "@/lib/anime/library-store";
import { useSettingsStore } from "@/lib/settings-store";
import { seenIndex } from "@/lib/anime/progress";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import type { Episode, Lang } from "@/lib/anime/types";

export const Route = createFileRoute("/watch")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { id: string; lang?: Lang; title?: string } => ({
    id: typeof search.id === "string" ? search.id : "",
    lang: search.lang === "dub" ? "dub" : search.lang === "sub" ? "sub" : undefined,
    title: typeof search.title === "string" ? search.title : undefined,
  }),
  component: WatchPage,
});

function WatchPage() {
  const { id, lang: requestedLang, title: hint } = Route.useSearch();
  const navigate = useNavigate();
  const parsed = useMemo(() => parseEpisodeId(id), [id]);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pick, setPick] = useState(0);
  const [countdown, setCountdown] = useState(false);

  const titleQuery = useQuery({
    queryKey: ["title", parsed?.slug, hint],
    queryFn: () => fetchTitle({ data: { id: parsed!.slug, title: hint || undefined } }),
    enabled: Boolean(parsed),
  });
  const titleData = titleQuery.data;
  const season =
    titleData?.seasons.find((s) => s.base === parsed?.base && s.kind !== "scan") ??
    titleData?.seasons.find((s) => s.kind !== "scan");

  const langs = season?.langs.length ? season.langs : ["sub", "dub"];
  const available = {
    sub: langs.some((l) => /^(sub|vostfr|vo)$/i.test(l)),
    dub: langs.some((l) => /^(dub|vf|vf1|vf2)$/i.test(l)),
  };
  const wanted: Lang = requestedLang ?? (parsed?.lang === "vf" ? "dub" : "sub");
  const lang = titleData ? resolveLang(wanted, available) : wanted;

  const episodes: Episode[] = useMemo(() => {
    if (!parsed || !season) return [];
    const count = Math.max(season.episodes || 1, parsed.index, 1);
    return Array.from({ length: Math.min(count, 2000) }, (_, i) => {
      const n = i + 1;
      return {
        id: makeEpisodeId(parsed.slug, season.base, "vostfr", n),
        number: n,
        label: String(n),
        title: seasonLabel(season.base, season.label),
        sub: available.sub,
        dub: available.dub,
      };
    });
  }, [parsed, season, available.sub, available.dub]);

  const list = useMemo(
    () =>
      episodes.map((ep) => ({
        ...ep,
        id: makeEpisodeId(parsed!.slug, season!.base, lang === "dub" ? "vf" : "vostfr", ep.number),
      })),
    [episodes, parsed, season, lang],
  );

  const streams = useQuery({
    queryKey: ["streams", id, lang, attempt],
    queryFn: () =>
      fetchStreams({
        data: {
          id: parsed!.slug,
          season: parsed!.base,
          episode: parsed!.index,
          lang,
          title: hint || titleData?.item.title,
        },
      }),
    enabled: Boolean(parsed) && Boolean(titleData) && !titleQuery.isPending,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const sources = streams.data ?? [];
  const active = sources[pick];

  useEffect(() => {
    if (!parsed || !streams.data?.length) return;
    const remembered = useLibraryStore.getState().sources[parsed.slug];
    const preferred = streams.data.findIndex(
      (src) =>
        src.providerName === remembered || src.host === remembered || src.label === remembered,
    );
    if (preferred > 0) setPick(preferred);
  }, [streams.data, parsed]);

  useEffect(() => {
    setCountdown(false);
    setPick(0);
    setPlayerError(null);
  }, [id, lang, attempt]);

  const saveProgress = useLibraryStore((s) => s.saveProgress);
  const saved = useLibraryStore((s) => s.progress[id]);
  const setLang = useLibraryStore((s) => s.setLang);
  const markStarted = useLibraryStore((s) => s.markStarted);
  const rememberSource = useLibraryStore((s) => s.rememberSource);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const favorite = useLibraryStore((s) => Boolean(s.favorites[parsed?.slug ?? ""]));
  const seen = useLibraryStore((s) =>
    parsed && season ? seenIndex(s.progress, parsed.slug, season.base) : 0,
  );
  const hydrated = useHydrated();
  const autoNext = useSettingsStore((s) => s.autoNext);

  const position = list.findIndex((e) => e.id === id);
  const prev = position > 0 ? list[position - 1] : undefined;
  const next = position >= 0 ? list[position + 1] : undefined;

  const goTo = (episodeId: string) =>
    void navigate({ to: "/watch", search: { id: episodeId, lang, title: titleData?.item.title } });

  const seriesTitle = titleData?.item.title;
  const seriesImage = titleData?.item.image ?? "";
  useEffect(() => {
    if (!parsed || !seriesTitle || !season) return;
    markStarted({
      episodeId: id,
      slug: parsed.slug,
      animeTitle: seriesTitle,
      image: seriesImage,
      label: `Épisode ${parsed.index}`,
      lang,
    });
  }, [id, lang, parsed, seriesTitle, seriesImage, season, markStarted]);

  if (!parsed) {
    return (
      <div className="px-[var(--gutter)] py-8">
        <p className="font-medium">Épisode invalide</p>
        <Button asChild className="mt-4">
          <Link to="/">Retour à l’accueil</Link>
        </Button>
      </div>
    );
  }

  const title = titleData?.item.title ?? hint ?? "Chargement…";
  const label = seasonLabel(season?.base ?? parsed.base, season?.label);

  return (
    <div className="px-[var(--gutter)] pt-6 pb-12 max-md:px-0 max-md:pt-0">
      <div className="mx-auto w-full max-w-[max(640px,calc((100dvh-200px)*16/9))]">
        {streams.isLoading ? (
          <div className="flex aspect-video w-full items-center justify-center rounded-panel bg-black max-md:rounded-none">
            <p className="text-sm text-muted">Interrogation des sources de streaming…</p>
          </div>
        ) : null}

        {active && !playerError ? (
          <VideoPlayer
            key={active.url}
            source={active}
            slug={parsed.slug}
            startAt={saved?.time ?? 0}
            onProgress={(time, duration) => {
              if (!Number.isFinite(duration) || duration <= 0) return;
              saveProgress({
                episodeId: id,
                slug: parsed.slug,
                animeTitle: title,
                image: seriesImage,
                label: `Épisode ${parsed.index}`,
                lang,
                time,
                duration,
                updatedAt: Date.now(),
              });
            }}
            onEnded={() => {
              if (next && autoNext) setCountdown(true);
            }}
            onNext={next ? () => goTo(next.id) : undefined}
            onPrev={prev ? () => goTo(prev.id) : undefined}
            onError={(message) => {
              if (pick < sources.length - 1) setPick(pick + 1);
              else setPlayerError(message);
            }}
          />
        ) : null}

        {streams.isError || (streams.isSuccess && !sources.length) || playerError ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-panel bg-surface px-6 text-center max-md:rounded-none">
            <TriangleAlert className="size-8 text-accent" />
            <p className="font-medium">Aucune source ne répond pour cet épisode</p>
            <p className="max-w-md text-sm text-muted">
              {playerError ??
                "Les sites sources sont indisponibles ou ont changé. Réessaie, ou essaie l’autre langue."}
            </p>
            <Button
              variant="subtle"
              onClick={() => {
                setPlayerError(null);
                setAttempt((n) => n + 1);
              }}
            >
              Réessayer
            </Button>
          </div>
        ) : null}

        {countdown && next ? (
          <UpNext key={id} onGo={() => goTo(next.id)} onCancel={() => setCountdown(false)} />
        ) : null}

        <div className="px-4 py-5 md:px-0">
          <p className="text-[14px] font-medium text-muted">
            {active?.label ?? active?.host ?? " "}
          </p>
          {sources.length > 1 ? (
            <label className="mt-2 flex max-w-full items-center gap-2 text-[14px] text-muted">
              Source
              <select
                value={pick}
                onChange={(event) => {
                  setPlayerError(null);
                  const chosen = Number(event.target.value);
                  setPick(chosen);
                  rememberSource(parsed.slug, sources[chosen].label ?? sources[chosen].host);
                }}
                className="h-11 min-w-0 max-w-full flex-1 truncate rounded-full bg-fill px-4 text-[14px] font-medium text-fg outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
              >
                {sources.map((src, i) => (
                  <option key={`${src.provider}-${src.url}`} value={i}>
                    {i + 1} sur {sources.length} · {src.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-[34px]">
              <Link
                to="/title/$id"
                params={{ id: parsed.slug }}
                search={{ title }}
                className="transition-colors hover:text-accent"
              >
                {title}
              </Link>
            </h1>
            <Button
              variant="subtle"
              size="icon"
              aria-label={hydrated && favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              onClick={() =>
                toggleFavorite({
                  slug: parsed.slug,
                  title,
                  image: seriesImage,
                  banner: titleData?.item.banner ?? seriesImage,
                })
              }
            >
              <Heart className={cn("size-5", hydrated && favorite && "fill-accent text-accent")} />
            </Button>
          </div>
          <p className="mt-1 text-[15px] font-medium text-accent">
            {label} · Épisode {parsed.index} · {langLabel(lang)}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="subtle" disabled={!prev} onClick={() => prev && goTo(prev.id)}>
              <ChevronLeft className="size-5" />
              Précédent
            </Button>
            <Button variant="default" disabled={!next} onClick={() => next && goTo(next.id)}>
              Suivant
              <ChevronRight className="size-5" />
            </Button>
            <LangToggle
              available={available}
              lang={lang}
              onChange={(l) => {
                setLang(l);
                setPlayerError(null);
                void navigate({ to: "/watch", search: { id, lang: l, title } });
              }}
            />
            <Button asChild variant="subtle">
              <a href={downloadHref(parsed.slug, parsed.base, parsed.index, lang, title)} download>
                <Download className="size-4" />
                Télécharger
              </a>
            </Button>
          </div>
        </div>

        {titleQuery.isLoading ? <Skeleton className="mx-4 h-40 rounded-card md:mx-0" /> : null}
        {list.length > 1 ? (
          <div className="px-4 pb-8 md:px-0">
            <h2 className="mb-3 text-[24px]">Épisodes</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2">
              {list.map((ep) => {
                const isSeen = (parseEpisodeId(ep.id)?.index ?? 0) < seen;
                return (
                  <Link
                    key={ep.id}
                    to="/watch"
                    search={{ id: ep.id, lang, title }}
                    aria-current={ep.id === id ? "true" : undefined}
                    className="chip px-0"
                    data-tone={ep.id === id ? "current" : isSeen ? "seen" : undefined}
                  >
                    {isSeen && ep.id !== id ? <Check className="size-3.5 shrink-0" /> : null}
                    {ep.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function UpNext({ onGo, onCancel }: { onGo: () => void; onCancel: () => void }) {
  const [left, setLeft] = useState(10);
  const go = useRef(onGo);
  go.current = onGo;
  useEffect(() => {
    if (left <= 0) return go.current();
    const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);
  return (
    <div className="surface mx-4 mt-4 flex items-center justify-between gap-3 rounded-full py-2 pr-2 pl-6 md:mx-0">
      <p className="text-[14px]">
        Épisode suivant dans <span className="tabular-nums">{left}</span> s
      </p>
      <Button variant="subtle" onClick={onCancel}>
        Annuler
      </Button>
    </div>
  );
}
