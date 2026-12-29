import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchHealth, fetchSources } from "@/lib/anime/functions";
import { HEALTH_TTL_MS, STATUS } from "@/lib/anime/health";
import { sourceName } from "@/lib/anime/sources";

export const Route = createFileRoute("/status")({ component: StatusPage });

function StatusPage() {
  const health = useQuery({
    queryKey: ["health", true],
    queryFn: () => fetchHealth({ data: { wait: true } }),
    staleTime: HEALTH_TTL_MS,
  });
  const sources = useQuery({
    queryKey: ["sources"],
    queryFn: () => fetchSources(),
    staleTime: 10 * 60_000,
  });
  const report = health.data;

  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-6 pb-16">
      <h1 className="display-title">État des sources</h1>
      <p className="text-muted mt-1 text-sm">
        Contrôles en direct du catalogue agrégé, des {sources.data?.length ?? "19"} sites sources et
        des playlists TV. Le site scrape ces sites : si l’un d’eux change, ça se voit ici.
      </p>

      {health.isPending ? (
        <div className="mt-6 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : !report ? (
        <p className="mt-6 text-sm">Impossible de lire l’état du service.</p>
      ) : (
        <>
          <p
            className="mt-6 text-lg font-medium"
            data-tone={STATUS[report.status].tone}
            role="status"
          >
            {STATUS[report.status].icon} {STATUS[report.status].label}
          </p>
          <ul className="bg-elevated mt-3 divide-y divide-white/10 rounded-xl">
            {report.checks.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <span>
                  <span className="mr-2" aria-hidden>
                    {!c.ok ? "✗" : c.warn ? "!" : "✓"}
                  </span>
                  <span className="sr-only">
                    {!c.ok ? "Échec : " : c.warn ? "À surveiller : " : "Réussi : "}
                  </span>
                  {c.label}
                </span>
                <span className="text-muted text-right">
                  {c.detail} · {c.ms} ms
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted mt-3 text-xs">
            Vérifié à {new Date(report.at).toLocaleTimeString("fr-FR")} (mis en cache{" "}
            {HEALTH_TTL_MS / 60_000} min).
          </p>
        </>
      )}

      <h2 className="section-title mt-10 mb-3">Sites sources</h2>
      {sources.isPending ? (
        <Skeleton className="h-48 w-full rounded-card" />
      ) : (
        <ul className="bg-elevated divide-y divide-white/10 rounded-xl">
          {sources.data?.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <span className="flex items-center gap-2">
                <span aria-hidden>{s.ok === false ? "✗" : s.ok ? "✓" : "·"}</span>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium hover:text-accent"
                >
                  {sourceName(s.id)}
                </a>
                {s.metadataOnly ? <span className="text-muted text-xs">catalogue seul</span> : null}
                {!s.enabled ? <span className="text-muted text-xs">désactivé</span> : null}
              </span>
              <span className="text-muted text-xs">
                {[s.catalogue && "catalogue", s.search && "recherche", s.streams && "lecteurs"]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}

      <Button
        className="mt-4"
        onClick={() => {
          void health.refetch();
          void sources.refetch();
        }}
        disabled={health.isFetching || sources.isFetching}
      >
        {health.isFetching ? "Vérification…" : "Revérifier"}
      </Button>
    </div>
  );
}
