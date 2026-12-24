import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search as SearchIcon, Tv as TvIcon, X } from "lucide-react";
import { fetchTv } from "@/lib/anime/functions";
import { Input } from "@/components/ui/input";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoPlayer } from "@/components/video-player";
import { EmptyState } from "@/components/empty-state";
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
      <h1 className="display-title">TV en direct</h1>
      <p className="text-muted mt-1 text-sm">
        {tv.data?.channels.length
          ? `${tv.data.channels.length} chaînes issues de ${tv.data.playlists.filter((p) => !p.error).length} playlists publiques.`
          : "Import des playlists en cours…"}
      </p>

      {selected && source ? (
        <section className="mx-auto mt-6 w-full max-w-[max(640px,calc((100dvh-260px)*16/9))]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {selected.logo ? (
                <img src={selected.logo} alt="" className="h-10 w-14 object-contain" />
              ) : (
                <TvIcon className="size-6 text-accent" />
              )}
              <div className="min-w-0">
                <h2 className="truncate text-[20px] font-medium">{selected.name}</h2>
                <p className="text-sm text-muted">{selected.group}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Fermer le lecteur"
              onClick={() => void navigate({ search: { url: "", group: groupParam } })}
              className="flex size-11 items-center justify-center rounded-full bg-fill hover:bg-fill-hover"
            >
              <X className="size-5" />
            </button>
          </div>
          <VideoPlayer
            source={source}
            slug={`tv:${selected.name}`}
            startAt={0}
            onProgress={() => undefined}
            onEnded={() => undefined}
            onError={() => undefined}
          />
        </section>
      ) : null}

      <div className="relative mt-8">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une chaîne…"
          className="h-12 pl-12"
        />
      </div>

      <div role="group" aria-label="Catégorie" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        <Chip active={!groupParam} onClick={() => void navigate({ search: { url: "", group: "" } })}>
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
        <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-card" />
          ))}
        </div>
      ) : channels.length ? (
        <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
          {channels.map((c) => (
            <button
              key={c.url}
              type="button"
              onClick={() => void navigate({ search: { url: c.url, group: groupParam } })}
              className="surface flex h-24 flex-col items-center justify-center gap-2 rounded-card px-3 text-center transition-colors hover:bg-fill-hover"
              data-tone={c.url === selectedUrl ? "current" : undefined}
            >
              {c.logo ? (
                <img
                  src={c.logo}
                  alt=""
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="max-h-9 max-w-[110px] object-contain"
                />
              ) : (
                <TvIcon className="size-6 text-muted" />
              )}
              <span className="line-clamp-1 w-full text-[14px] font-medium">{c.name}</span>
              <span className="line-clamp-1 text-[12px] text-muted">{c.group}</span>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState label="Lampion, triste" title="Aucune chaîne">
          Aucune chaîne ne correspond à ce filtre.
        </EmptyState>
      )}
    </div>
  );
}
