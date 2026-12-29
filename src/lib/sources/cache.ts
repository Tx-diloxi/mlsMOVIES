import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Cache serveur mémoire + disque facultatif : évite de re-scraper les sources à chaque requête. */
const memory = new Map<string, { expires: number; value: unknown }>();
const MAX_ENTRIES = 400;
const CACHE_DIR = process.env.MLSMOVIES_CACHE_DIR ?? path.join(process.cwd(), ".cache");
let diskReady: Promise<void> | null = null;

function fileFor(key: string) {
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 32);
  return path.join(CACHE_DIR, `${hash}.json`);
}

function disk() {
  diskReady ??= mkdir(CACHE_DIR, { recursive: true })
    .then(() => undefined)
    .catch(() => undefined);
  return diskReady;
}

/** Chargements en cours : les appels simultanés sur une même clé partagent le même chargement. */
const pending = new Map<string, Promise<unknown>>();

export async function cached<T>(
  key: string,
  ttlMs: number | ((value: T) => number),
  load: () => Promise<T>,
): Promise<T> {
  const hit = memory.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const inFlight = pending.get(key);
  if (inFlight) return inFlight as Promise<T>;
  const run = loadEntry(key, ttlMs, load).finally(() => pending.delete(key));
  pending.set(key, run);
  return run;
}

async function loadEntry<T>(
  key: string,
  ttlMs: number | ((value: T) => number),
  load: () => Promise<T>,
): Promise<T> {
  const now = Date.now();

  if (memory.size > MAX_ENTRIES) {
    for (const [k, v] of memory) if (v.expires <= now) memory.delete(k);
    if (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value!);
  }

  // Repli disque : survit aux redémarrages en local, ignoré si le système est en lecture seule (Vercel).
  const file = fileFor(key);
  try {
    const raw = await readFile(file, "utf8");
    const entry = JSON.parse(raw) as { expires: number; value: T };
    if (entry.expires > now) {
      memory.set(key, entry);
      return entry.value;
    }
  } catch {
    /* pas de cache disque */
  }

  const value = await load();
  const ttl = typeof ttlMs === "function" ? ttlMs(value) : ttlMs;
  const entry = { expires: Date.now() + ttl, value };
  memory.set(key, entry);
  await disk();
  writeFile(file, JSON.stringify(entry)).catch(() => undefined);
  return value;
}

/** Parcourt les entrées mémoire dont la clé commence par `prefix` (utilisé pour rapprocher les sources). */
export function cachedValues<T>(prefix: string): T[] {
  const out: T[] = [];
  for (const [k, v] of memory) if (k.startsWith(prefix)) out.push(v.value as T);
  return out;
}
