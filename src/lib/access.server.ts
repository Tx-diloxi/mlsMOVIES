import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getCookie } from "@tanstack/react-start/server";

/** Verrouillage du site par code partagé : cookie signé HttpOnly, sans compte ni base de données. */
export const ACCESS_COOKIE = "mlsmovies_access";
const SALT = "mlsmovies-access-v1";
const DEFAULT_CODE = "mlsmovies2026";

/** Code configuré dans .env / variables d'environnement (ou code de démarrage par défaut). */
export function configuredCode(): string {
  const fromProcess = typeof process !== "undefined" ? process.env.MLSMOVIES_ACCESS_CODE : "";
  const fromVite = import.meta.env?.MLSMOVIES_ACCESS_CODE;
  return String(fromProcess || fromVite || DEFAULT_CODE).trim();
}

export function accessToken(): string {
  return createHmac("sha256", SALT).update(configuredCode()).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

export function checkAccessCode(input: string): boolean {
  return safeEqual(input.trim(), configuredCode());
}

export function verifyAccessCookie(value?: string | null): boolean {
  if (!value) return false;
  return safeEqual(value, accessToken());
}

export function cookieValue(header: string | null, name = ACCESS_COOKIE): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return part.slice(i + 1).trim();
      }
    }
  }
  return undefined;
}

/** Vérifie l'accès depuis le contexte d'une server function (TanStack Start). */
export function hasServerFnAccess(): boolean {
  return verifyAccessCookie(getCookie(ACCESS_COOKIE));
}

/** Vérifie l'accès depuis une requête HTTP brute (/api/*). */
export function hasRequestAccess(request: Request): boolean {
  return verifyAccessCookie(cookieValue(request.headers.get("cookie")));
}

export function serializeAccessCookie(): string {
  return `${ACCESS_COOKIE}=${accessToken()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}

export function serializeClearCookie(): string {
  return `${ACCESS_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Frein de base contre le brute-force du code (par IP, en mémoire). */
const attempts = new Map<string, { n: number; reset: number }>();
export function tooManyAttempts(request: Request): boolean {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const now = Date.now();
  const hit = attempts.get(ip);
  if (!hit || hit.reset < now) {
    attempts.set(ip, { n: 1, reset: now + 15 * 60_000 });
    return false;
  }
  hit.n++;
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
  return hit.n > 8;
}
