import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Search as SearchIcon } from "lucide-react";
import { AnimeCard } from "@/components/anime-card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchCatalogue, fetchSearch, fetchTv } from "@/lib/anime/functions";
import { Chip } from "@/components/ui/chip";
import { MOODS, MoodTiles } from "@/components/mood-tiles";
import { EmptyState, LampionLoading } from "@/components/empty-state";
import { useDebounced } from "@/lib/use-debounced";
import { SOURCE_LIST } from "@/lib/anime/sources";
import type { CatalogueType } from "@/lib/anime/types";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
  }),
  component: SearchPage,
});

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-7";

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

  const tv = useQuery({
    queryKey: ["tv"],
    queryFn: () => fetchTv(),
    enabled: type === "TV",
    staleTime: 30 * 60_000,
  });
  const tvItems = (tv.data?.channels ?? [])
    .filter((c) => !genre || (c.group ?? "").toLowerCase().includes(genre.toLowerCase()))
    .filter((c) => !debounced.trim() || c.name.toLowerCase().includes(debounced.trim().toLowerCase()));

  return (
    <div className="px-[var(--gutter)] pt-6 pb-16 max-md:pt-2">
      <h1 className="display-title mb-10">Explorer</h1>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-5 z-[1] size-[22px] -translate-y-1/2 text-muted" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher un film, une série, un anime, une chaîne…"
          className="h-20 rounded-none border-0 border-b-2 border-fg/25 bg-transparent pl-14 text-[clamp(1.5rem,3vw,2.5rem)] shadow-none focus-visible:border-accent focus-visible:ring-0"
          ref={inputRef}
        />
      </div>

      <FilterRow label="Type">
        <Chip active={type === ""} onClick={() => setType("")}>
          Tout
        </Chip>
        {KINDS.map((k) => (
          <Chip key={k.value} active={type === k.value} onClick={() => setType(k.value)}>
            {k.value}
          </Chip>
        ))}
      </FilterRow>

      <div className="mt-3 flex items-start gap-2 overflow-x-auto pb-1">
        <span className="w-14 shrink-0 pt-2 text-[14px] font-medium text-muted">Source</span>
        <div className="flex items-center gap-2">
          <Chip active={source === "all"} onClick={() => setSource("all")}>
            Toutes
          </Chip>
          {SOURCE_LIST.map((s) => (
            <Chip key={s.id} active={source === s.id} onClick={() => setSource(s.id)}>
              {s.name}
            </Chip>
          ))}
        </div>
      </div>

      {type === "TV" ? (
        <div className="mt-10">
          <h2 className="mb-4 section-title">Chaînes en direct</h2>
          {tv.isLoading ? <GridSkeleton /> : null}
          {tvItems.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
              {tvItems.map((c) => (
                <Button
                  key={c.url}
                  asChild
                  variant="subtle"
                  className="h-auto min-h-20 justify-start px-4 py-3"
                >
                  <Link to="/tv" search={{ url: c.url }}>
                    {c.logo ? (
                      <img src={c.logo} alt="" className="h-8 w-12 object-contain" loading="lazy" />
                    ) : null}
                    <span className="text-left">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block truncate text-xs text-muted">{c.group}</span>
                    </span>
                  </Link>
                </Button>
              ))}
            </div>
          ) : !tv.isLoading ? (
            <EmptyState label="Lampion, triste" title="Aucune chaîne">
              Essaie un autre nom ou une autre catégorie.
            </EmptyState>
          ) : null}
        </div>
      ) : searching ? (
        <div className="mt-10">
          {results.isFetching ? (
            <>
              <LampionLoading />
              <GridSkeleton />
            </>
          ) : null}
          {results.isError && !results.data?.length ? (
            <EmptyState label="Lampion, triste, la recherche a échoué" title="La recherche a échoué">
              Réessaie dans un instant.
            </EmptyState>
          ) : null}
          {!results.isFetching && results.data?.length ? (
            <div className={GRID}>
              {results.data.map((anime) => (
                <AnimeCard key={anime.slug} anime={anime} fluid />
              ))}
            </div>
          ) : !results.isFetching && !results.isError ? (
            <EmptyState label="Lampion, triste, ne trouve rien" title="Rien trouvé">
              Aucun résultat pour « {debounced.trim()} » sur cette sélection de sources.
            </EmptyState>
          ) : null}
        </div>
      ) : (
        <div className="mt-10">
          <h2 className="mb-4 section-title">Parcourir par ambiance</h2>
          <MoodTiles active={genre} onPick={setGenre} />
          <h2 className="mt-14 mb-5 section-title">
            {genre ? (MOODS.find((m) => m.genre === genre)?.label ?? genre) : "Catalogue"}
          </h2>
          {catalogue.isLoading ? (
            <>
              <LampionLoading text="Lampion feuillette les sources…" />
              <GridSkeleton />
            </>
          ) : null}
          {catalogue.isError ? (
            <EmptyState label="Lampion, triste, n'arrive pas à charger" title="Catalogue injoignable">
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
              .map((anime) => (
                <AnimeCard key={anime.slug} anime={anime} fluid />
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
        <Skeleton key={i} className="aspect-[2/3] w-full rounded-card" />
      ))}
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-1 mt-5 flex items-center gap-2 overflow-x-auto px-1 pb-1"
    >
      <span className="w-14 shrink-0 text-[14px] font-medium text-muted">{label}</span>
      {children}
    </div>
  );
}
