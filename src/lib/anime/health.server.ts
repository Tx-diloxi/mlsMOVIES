import { getCatalogue, getSourceHealth } from "@/lib/sources/aggregate";
import { getTv } from "@/lib/sources/tv";
import { plural } from "@/lib/utils";
import { HEALTH_TTL_MS, type HealthCheck, type HealthReport, type HealthStatus } from "./health";

/** Contrôles de santé multi-sources : catalogue agrégé, sources et TV en direct. */
export function overall(checks: HealthCheck[]): HealthStatus {
  if (checks.some((c) => !c.ok && c.core)) return "down";
  return checks.some((c) => !c.ok || c.warn) ? "degraded" : "ok";
}

async function runChecks(): Promise<HealthCheck[]> {
  const out: HealthCheck[] = [];
  const t0 = Date.now();
  try {
    const res = await getCatalogue({ page: 1 });
    out.push({
      id: "catalogue",
      label: "Catalogue multi-sources",
      core: true,
      ok: res.items.length > 0,
      detail: res.items.length
        ? `${plural(res.items.length, "titre")} sur ${plural(res.providers.filter((p) => !p.error).length, "source")}`
        : "aucun titre récupéré",
      ms: Date.now() - t0,
    });
  } catch (e) {
    out.push({
      id: "catalogue",
      label: "Catalogue multi-sources",
      core: true,
      ok: false,
      detail: e instanceof Error ? e.message : "erreur inconnue",
      ms: Date.now() - t0,
    });
  }

  const t1 = Date.now();
  const sources = await getSourceHealth();
  const alive = sources.filter((s) => s.ok && s.enabled);
  out.push({
    id: "sources",
    label: "Sources de streaming",
    core: false,
    ok: alive.length > 0,
    warn: alive.length < 3,
    detail: `${alive.length} / ${sources.length} sources joignables`,
    ms: Date.now() - t1,
  });

  const t2 = Date.now();
  const tv = await getTv();
  const livePlaylists = tv.playlists.filter((p) => !p.error);
  out.push({
    id: "tv",
    label: "TV en direct",
    core: false,
    ok: livePlaylists.length > 0,
    warn: livePlaylists.length === 0,
    detail: livePlaylists.length
      ? `${plural(tv.channels.length, "chaîne")} sur ${plural(livePlaylists.length, "playlist")}`
      : "aucune playlist joignable",
    ms: Date.now() - t2,
  });

  return out;
}

let last: HealthReport | null = null;
let running: Promise<HealthReport> | null = null;

function refresh(): Promise<HealthReport> {
  running ??= runChecks()
    .then((checks) => (last = { at: Date.now(), status: overall(checks), checks }))
    .finally(() => {
      running = null;
    });
  return running;
}

/** `wait: false` ne bloque jamais : renvoie le dernier rapport connu et rafraîchit en arrière-plan. */
export async function getHealth(wait = true): Promise<HealthReport | null> {
  if (last && Date.now() - last.at < HEALTH_TTL_MS) return last;
  if (wait) return refresh();
  void refresh();
  return last;
}
