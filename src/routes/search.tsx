import { useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, Search as SearchIcon, Tv as TvIcon, X } from "lucide-react";
import { AnimeCard } from "@/components/anime-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchCatalogue, fetchSearch, fetchTv } from "@/lib/anime/functions";
import { Chip } from "@/components/ui/chip";
import { MOODS, MoodTiles } from "@/components/mood-tiles";
import { EmptyState, LampionLoading } from "@/components/empty-state";
import { useDebounced } from "@/lib/use-debounced";
import { SOURCE_LIST } from "@/lib/anime/sources";
import { usePeopleSearch } from "@/lib/anime/use-tmdb";
import { PersonTile } from "@/components/person-tile";
import { cn } from "@/lib/utils";
import type { CatalogueType } from "@/lib/anime/types";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
  }),
  component: SearchPage,
});

const GRID =
  "stagger grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-4 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]";

const KINDS: { value: CatalogueType; api?: "movie" | "series" | "anime" | "scan" }[] = [
  { value: "Film", api: "movie" },
  { value: "Série", api: "series" },
  { value: "Anime", api: "anime" },
  { value: "Scans", api: "scan" },
  { value: "TV" },
];

function SearchPage() {
  const { q: initial } = Route.useSearch();
  const [query, setQuery] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);
  const [genre, setGenre] = useState("");
  const [type, setType] = useState<CatalogueType | "">("");
  const [source, setSource] = useState<string>("all");
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const debounced = useDebounced(query, 400);
  const searching = debounced.trim().length > 1;
  const apiKind = KINDS.find((k) => k.value === type)?.api;

  const results = useQuery({
    queryKey: ["search", debounced.trim(), apiKind ?? "all", source],
    queryFn: () =>
      fetchSearch({
        data: {
          query: debounced,
          kind: apiKind,
          source: source === "all" ? undefined : source,
        },
      }),
    enabled: searching && type !== "TV",
  });

  const catalogue = useInfiniteQuery({
    queryKey: ["catalogue", apiKind ?? "all", source, genre],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      fetchCatalogue({
        data: {
          page: pageParam,
          kind: apiKind,
          source: source === "all" ? undefined : source,
        },
      }),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !searching && type !== "TV",
    staleTime: 10 * 60_000,
  });

  // Recherche par acteur : « DiCaprio » trouve la personne, sa page donne ses films.
  const people = usePeopleSearch(
    type === "" || type === "Film" || type === "Série" ? debounced : "",
  );
  const sourceName = SOURCE_LIST.find((s) => s.id === source)?.name;

  const tv = useQuery({
    queryKey: ["tv"],
    queryFn: () => fetchTv(),
    enabled: type === "TV",
    staleTime: 30 * 60_000,
  });
  const tvItems = (tv.data?.channels ?? [])
    .filter((c) => !genre || (c.group ?? "").toLowerCase().includes(genre.toLowerCase()))
    .filter(
      (c) => !debounced.trim() || c.name.toLowerCase().includes(debounced.trim().toLowerCase()),
    );

  return (
    <div className="px-[var(--gutter)] pt-6 pb-16 max-md:pt-2">
      <header className="mb-8 max-w-2xl">
        <h1 className="display-title">Explorer</h1>
        <p className="mt-3 text-[16px] text-muted md:text-[17px]">
          Films, séries, animes, chaînes et acteurs
        </p>
      </header>

      <div className="glass-strong relative flex h-16 items-center gap-3 rounded-full pr-3 pl-5 transition-[box-shadow] focus-within:ring-2 focus-within:ring-accent/70 sm:h-[68px] sm:pl-6">
        <SearchIcon className="pointer-events-none size-[22px] shrink-0 text-accent" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Un titre, un acteur, une chaîne"
          aria-label="Rechercher un titre"
          ref={inputRef}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-[17px] text-fg outline-none placeholder:text-muted sm:text-[19px]"
        />
        {query ? (
          <button
            type="button"
            aria-label="Effacer la recherche"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className={buttonVariants({ variant: "subtle", size: "icon", className: "shrink-0" })}
          >
            <X className="size-[18px]" />
          </button>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Type">
          <Chip active={type === ""} onClick={() => setType("")}>
            Tout
          </Chip>
          {KINDS.map((k) => (
            <Chip key={k.value} active={type === k.value} onClick={() => setType(k.value)}>
              {k.value}
            </Chip>
          ))}
        </div>
        {type !== "TV" ? (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={sourcesOpen}
            aria-controls="sources-panel"
            onClick={() => setSourcesOpen((v) => !v)}
            className="text-muted hover:text-fg"
          >
            Sources{source !== "all" && sourceName ? ` · ${sourceName}` : ""}
            <ChevronDown
              className={cn(
                "size-4 transition-transform duration-[var(--motion-quick)]",
                sourcesOpen && "rotate-180",
              )}
            />
          </Button>
        ) : null}
      </div>
      {sourcesOpen && type !== "TV" ? (
        <div
          id="sources-panel"
          className="mt-3 flex flex-wrap gap-2"
          role="group"
          aria-label="Source"
        >
          <Chip active={source === "all"} onClick={() => setSource("all")}>
            Toutes
          </Chip>
          {SOURCE_LIST.map((s) => (
            <Chip key={s.id} active={source === s.id} onClick={() => setSource(s.id)}>
              {s.name}
            </Chip>
          ))}
        </div>
      ) : null}

      {type === "TV" ? (
        <div className="mt-12">
          <h2 className="section-title mb-5">Chaînes en direct</h2>
          {tv.isLoading ? <GridSkeleton /> : null}
          {tvItems.length ? (
            <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-3">
              {tvItems.map((c, i) => (
                <Link
                  key={c.url}
                  to="/tv"
                  search={{ url: c.url }}
                  style={{ "--i": i } as React.CSSProperties}
                  className="card-soft group flex min-h-[84px] items-center gap-3.5 px-4 py-3"
                >
                  <span className="flex h-11 w-14 shrink-0 items-center justify-center rounded-sm bg-fill">
                    {c.logo ? (
                      <img
                        src={c.logo}
                        alt=""
                        className="channel-logo max-h-9 max-w-12 object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <TvIcon className="size-5 text-accent" />
                    )}
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-[15px] font-medium group-hover:text-accent">
                      {c.name}
                    </span>
                    <span className="block truncate text-[13px] text-muted">{c.group}</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : !tv.isLoading ? (
            <EmptyState label="Lampion, triste" title="Aucune chaîne">
              Essaie un autre nom ou une autre catégorie.
            </EmptyState>
          ) : null}
        </div>
      ) : searching ? (
        <div className="mt-12">
          {people.data?.length ? (
            <section aria-labelledby="people-title" className="mb-12">
              <h2 id="people-title" className="section-title mb-5">
                Personnes
              </h2>
              <ul className="-mx-1 flex gap-5 overflow-x-auto px-1 pb-2 [scrollbar-width:none] sm:gap-7 [&::-webkit-scrollbar]:hidden">
                {people.data.map((person) => (
                  <PersonTile
                    key={person.id}
                    id={person.id}
                    name={person.name}
                    photo={person.photo}
                    subtitle={
                      person.knownFor.length
                        ? person.knownFor
                            .slice(0, 2)
                            .map((k) => k.title)
                            .join(", ")
                        : person.department
                    }
                  />
                ))}
              </ul>
            </section>
          ) : null}
          <h2 className="section-title mb-5">Titres</h2>
          {results.isFetching ? (
            <>
              <LampionLoading />
              <GridSkeleton />
            </>
          ) : null}
          {results.isError && !results.data?.length ? (
            <EmptyState
              label="Lampion, triste, la recherche a échoué"
              title="La recherche a échoué"
            >
              Réessaie dans un instant.
            </EmptyState>
          ) : null}
          {!results.isFetching && results.data?.length ? (
            <div className={GRID}>
              {results.data.map((anime, i) => (
                <div key={anime.slug} style={{ "--i": i } as React.CSSProperties}>
                  <AnimeCard anime={anime} fluid />
                </div>
              ))}
            </div>
          ) : !results.isFetching && !results.isError ? (
            <EmptyState label="Lampion, triste, ne trouve rien" title="Rien trouvé">
              Aucun résultat pour « {debounced.trim()} » sur cette sélection de sources.
            </EmptyState>
          ) : null}
        </div>
      ) : (
        <div className="mt-12">
          <h2 className="section-title mb-5">Ambiances</h2>
          <MoodTiles active={genre} onPick={setGenre} />
          <h2 className="section-title mt-14 mb-5">
            {genre ? (MOODS.find((m) => m.genre === genre)?.label ?? genre) : "Tout le catalogue"}
          </h2>
          {catalogue.isLoading ? (
            <>
              <LampionLoading text="Lampion feuillette les sources…" />
              <GridSkeleton />
            </>
          ) : null}
          {catalogue.isError ? (
            <EmptyState
              label="Lampion, triste, n'arrive pas à charger"
              title="Catalogue injoignable"
            >
              Impossible de charger le catalogue pour le moment.
            </EmptyState>
          ) : null}
          {catalogue.data && !catalogue.data.pages[0]?.items.length ? (
            <EmptyState label="Lampion, triste, ne trouve rien" title="Rien pour ces filtres">
              Essaie d’en retirer un.
            </EmptyState>
          ) : null}
          <div className={GRID}>
            {catalogue.data?.pages
              .flatMap((p) => p.items)
              .map((anime, i) => (
                <div key={anime.slug} style={{ "--i": i } as React.CSSProperties}>
                  <AnimeCard anime={anime} fluid />
                </div>
              ))}
          </div>
          {catalogue.hasNextPage ? (
            <Button
              variant="subtle"
              className="mt-10"
              disabled={catalogue.isFetchingNextPage}
              onClick={() => void catalogue.fetchNextPage()}
            >
              {catalogue.isFetchingNextPage ? "Chargement…" : "Voir plus"}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className={GRID}>
      {Array.from({ length: 10 }).map((_, i) => (
        <Skeleton key={i} className="skeleton-shine aspect-[2/3] w-full rounded-poster" />
      ))}
    </div>
  );
}
