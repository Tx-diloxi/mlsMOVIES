import { useMemo } from "react";
import { buttonVariants } from "@/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Radio } from "lucide-react";
import { AnimeCard } from "@/components/anime-card";
import { Hero } from "@/components/hero";
import { ImmersiveHome } from "@/components/immersive-home";
import { useMediaQuery } from "@/lib/use-media-query";
import { EditorialRow, SectionRow } from "@/components/section-row";
import { Button } from "@/components/ui/button";
import { RecapCard, ResumeCard } from "@/components/home-cards";
import { PageLoader } from "@/components/empty-state";
import { fetchHome } from "@/lib/anime/functions";
import { useLibraryStore } from "@/lib/anime/library-store";
import { resumeItems } from "@/lib/anime/resume";
import { useTrending } from "@/lib/anime/use-tmdb";
import type { AnimeCard as AnimeCardData } from "@/lib/anime/types";

export const Route = createFileRoute("/")({ component: Home });

const HERO_COUNT = 6;

function Home() {
  const home = useQuery({ queryKey: ["home"], queryFn: () => fetchHome() });
  const progress = useLibraryStore((s) => s.progress);
  const reading = useLibraryStore((s) => s.reading);
  const resume = useMemo(() => resumeItems(progress, reading).slice(0, 12), [progress, reading]);

  const trending = useTrending();

  // Carrousel : les titres tendance du jour sur TMDB qui sont dans le catalogue (dans l'ordre
  // TMDB), puis les premiers titres du catalogue. Seules les vraies bannières entrent : une
  // affiche portrait y serait rognée.
  const featured = useMemo(() => {
    const seen = new Set<string>();
    const out: AnimeCardData[] = [];
    const all = (home.data?.sections ?? []).flatMap((s) => s.items);
    const usable = (item: AnimeCardData) =>
      !seen.has(item.slug) && Boolean(item.banner) && item.banner !== item.image;
    const byTmdb = new Map<number, AnimeCardData>();
    for (const item of all)
      if (item.tmdbId && !byTmdb.has(item.tmdbId)) byTmdb.set(item.tmdbId, item);
    for (const id of trending.data?.ids ?? []) {
      const item = byTmdb.get(id);
      if (item && usable(item)) {
        seen.add(item.slug);
        out.push(item);
      }
    }
    for (const item of all) {
      if (out.length >= HERO_COUNT) break;
      if (usable(item)) {
        seen.add(item.slug);
        out.push(item);
      }
    }
    return out.slice(0, HERO_COUNT);
  }, [home.data, trending.data]);

  const sections = home.data?.sections ?? [];
  // Accueil immersif quand le mouvement est permis et qu'il y a assez de films à la une.
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // La section « À la une » est cherchée par son identifiant, pas par sa place dans la liste.
  const uneSection = sections.find((s) => s.id === "trending");
  const otherSections = sections.filter((s) => s !== uneSection);
  const uneFilms = uneSection?.items ?? [];
  const immersive = !reducedMotion && uneFilms.length >= 8 && featured.length > 0;
  const trendRows = [
    { id: "tmdb-movies", title: "Tendances films", items: trending.data?.movies ?? [] },
    { id: "tmdb-series", title: "Tendances séries", items: trending.data?.series ?? [] },
  ].filter((row) => row.items.length);

  const channels = useMemo(() => {
    const list = home.data?.tv.channels ?? [];
    const preferred = list.filter((c) => /généraliste|info|cinéma|film|sport/i.test(c.group ?? ""));
    return (preferred.length ? preferred : list).slice(0, 16);
  }, [home.data]);

  return (
    <div className="pb-4">
      {immersive ? (
        <ImmersiveHome films={uneFilms.slice(0, 20)} featured={featured} />
      ) : featured.length ? (
        <Hero items={featured} />
      ) : home.isLoading ? (
        <PageLoader text="Lampion prépare la séance…" />
      ) : null}

      <div className="space-y-12 pt-6 md:space-y-16 md:pt-8">
        {resume[0] ? <ResumeCard item={resume[0]} /> : null}

        {resume.length > 1 ? (
          <EditorialRow
            title="Reprendre la lecture"
            unit="épisode en cours"
            count={resume.length - 1}
          >
            {resume.slice(1).map((item) => (
              <AnimeCard
                key={item.key}
                anime={{
                  slug: item.slug,
                  title: item.title,
                  image: item.image,
                  banner: item.image,
                }}
                landscape
                resume={item}
              />
            ))}
          </EditorialRow>
        ) : null}

        {home.isError ? (
          <div className="px-[var(--gutter)]">
            <div className="card relative overflow-hidden px-6 py-8 md:px-10 md:py-10">
              <p className="eyebrow">Projection interrompue</p>
              <p className="section-title mt-2">Impossible de charger le catalogue</p>
              <p className="mt-2 max-w-lg text-[15px] text-muted">
                {home.error instanceof Error ? home.error.message : "Réessaie dans un instant."}
              </p>
              <Button variant="accent" className="mt-5" onClick={() => void home.refetch()}>
                Réessayer
              </Button>
            </div>
          </div>
        ) : null}

        {/* La pellicule montre déjà les films à la une : la rangée n'est pas répétée. */}
        {!immersive && uneSection ? <SectionRow section={uneSection} /> : null}
        {trendRows.map((section) => (
          <SectionRow key={section.id} section={section} />
        ))}
        {otherSections.map((section) => (
          <SectionRow key={section.id} section={section} />
        ))}

        {channels.length ? (
          <section className="space-y-5 px-[var(--gutter)]" aria-label="TV en direct">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow mb-2 flex items-center gap-2">
                  <Radio className="size-3.5" />
                  En direct
                </p>
                <h2 className="section-title">TV en direct</h2>
              </div>
              <Link to="/tv" className={buttonVariants({ variant: "subtle", size: "sm" })}>
                Toutes les chaînes
                <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pt-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {channels.map((c) => (
                <Link
                  key={c.url}
                  to="/tv"
                  search={{ url: c.url }}
                  className="group card-soft flex h-24 w-[168px] shrink-0 flex-col items-center justify-center gap-2.5 px-4 text-center"
                >
                  <span className="flex h-9 items-center justify-center">
                    {c.logo ? (
                      <img
                        src={c.logo}
                        alt=""
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="channel-logo max-h-9 max-w-[110px] object-contain"
                      />
                    ) : (
                      <Radio className="size-6 text-accent" />
                    )}
                  </span>
                  <span className="line-clamp-1 w-full text-[13px] font-medium text-fg group-hover:text-accent">
                    {c.name}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <RecapCard />
      </div>
    </div>
  );
}
