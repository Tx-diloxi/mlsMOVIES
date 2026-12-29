import { useMemo, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Radio, Search as SearchIcon, Tv as TvIcon, X } from "lucide-react";
import { fetchTv } from "@/lib/anime/functions";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoPlayer } from "@/components/video-player";
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/lib/utils";
import type { StreamSource } from "@/lib/anime/types";

export const Route = createFileRoute("/tv")({
  validateSearch: (search: Record<string, unknown>): { url?: string; group?: string } => ({
    url: typeof search.url === "string" ? search.url : undefined,
    group: typeof search.group === "string" ? search.group : undefined,
  }),
  component: TvPage,
});

function TvPage() {
  const { url: selectedUrl, group: groupParam } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [query, setQuery] = useState("");
  const tv = useQuery({
    queryKey: ["tv"],
    queryFn: () => fetchTv(),
    staleTime: 30 * 60_000,
  });

  const channels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (tv.data?.channels ?? []).filter(
      (c) =>
        (!groupParam || (c.group ?? "Autres") === groupParam) &&
        (!q || c.name.toLowerCase().includes(q) || (c.group ?? "").toLowerCase().includes(q)),
    );
  }, [tv.data, groupParam, query]);

  const selected = tv.data?.channels.find((c) => c.url === selectedUrl);
  const source: StreamSource | null = selected
    ? {
        kind: /\.m3u8(\?|$)/i.test(selected.url) ? "hls" : "mp4",
        url: `/api/proxy?u=${encodeURIComponent(selected.url)}&r=${encodeURIComponent(new URL(selected.url).origin + "/")}`,
        host: selected.name,
        lang: "dub",
      }
    : null;

  return (
    <div className="px-[var(--gutter)] pt-6 pb-16 max-md:pt-2">
      <header className="mb-8 max-w-2xl">
        <p className="eyebrow mb-3 flex items-center gap-2">
          <Radio className="size-3.5" />
          En direct
        </p>
        <h1 className="display-title">TV en direct</h1>
        <p className="mt-4 text-[15px] text-muted md:text-[16px]">
          {tv.data?.channels.length
            ? `${tv.data.channels.length} chaînes issues de ${tv.data.playlists.filter((p) => !p.error).length} playlists publiques.`
            : "Import des playlists en cours…"}
        </p>
      </header>

      {selected && source ? (
        <section className="mx-auto mb-10 w-full max-w-[max(640px,calc((100dvh-260px)*16/9))]">
          <div className="card overflow-hidden p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-fill">
                  {selected.logo ? (
                    <img src={selected.logo} alt="" className="channel-logo max-h-7 max-w-10 object-contain" />
                  ) : (
                    <TvIcon className="size-5 text-accent" />
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[19px] leading-tight font-medium">
                    {selected.name}
                  </h2>
                  <p className="text-[13px] text-muted">{selected.group}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fermer le lecteur"
                onClick={() => void navigate({ search: { url: "", group: groupParam } })}
                className={buttonVariants({
                  variant: "subtle",
                  size: "icon",
                  className: "shrink-0",
                })}
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="overflow-hidden rounded-card">
              <VideoPlayer
                source={source}
                slug={`tv:${selected.name}`}
                startAt={0}
                onProgress={() => undefined}
                onEnded={() => undefined}
                onError={() => undefined}
              />
            </div>
          </div>
        </section>
      ) : null}

      <div className="glass relative flex h-14 items-center gap-3 rounded-full pr-4 pl-5 transition-shadow focus-within:ring-2 focus-within:ring-accent/70">
        <SearchIcon className="pointer-events-none size-5 shrink-0 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une chaîne…"
          aria-label="Rechercher une chaîne"
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-[16px] text-fg outline-none placeholder:text-muted"
        />
        {query ? (
          <button
            type="button"
            aria-label="Effacer la recherche"
            onClick={() => setQuery("")}
            className={buttonVariants({ variant: "subtle", size: "icon", className: "shrink-0" })}
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <div role="group" aria-label="Catégorie" className="mt-4 flex flex-wrap gap-2">
        <Chip
          active={!groupParam}
          onClick={() => void navigate({ search: { url: "", group: "" } })}
        >
          Toutes
        </Chip>
        {(tv.data?.categories ?? []).map((g) => (
          <Chip
            key={g}
            active={groupParam === g}
            onClick={() => void navigate({ search: { url: "", group: g } })}
          >
            {g}
          </Chip>
        ))}
      </div>

      {tv.isLoading ? (
        <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="skeleton-shine h-28 rounded-card" />
          ))}
        </div>
      ) : channels.length ? (
        <div className="stagger mt-8 grid grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-3">
          {channels.map((c, i) => {
            const active = c.url === selectedUrl;
            return (
              <button
                key={c.url}
                type="button"
                style={{ "--i": i } as React.CSSProperties}
                onClick={() => void navigate({ search: { url: c.url, group: groupParam } })}
                className={cn(
                  "card-soft group flex min-h-[108px] flex-col items-center justify-center gap-2 px-3 py-3 text-center",
                  active && "bg-accent/10 ring-2 ring-accent",
                )}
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
                    <TvIcon className="size-6 text-muted" />
                  )}
                </span>
                <span
                  className={cn(
                    "line-clamp-1 w-full text-[14px] font-medium transition-colors group-hover:text-accent",
                    active && "text-accent",
                  )}
                >
                  {c.name}
                </span>
                <span className="line-clamp-1 text-[12px] text-muted">{c.group}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <EmptyState label="Lampion, triste" title="Aucune chaîne">
          Aucune chaîne ne correspond à ce filtre.
        </EmptyState>
      )}
    </div>
  );
}
