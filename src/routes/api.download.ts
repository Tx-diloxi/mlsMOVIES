import { createFileRoute } from "@tanstack/react-router";
import { hasRequestAccess } from "@/lib/access.server";
import { USER_AGENT } from "@/lib/sources/http";
import { getStreams, type StreamResult } from "@/lib/sources/aggregate";
import type { Lang } from "@/lib/sources/providers/types";

/** Nom de fichier sûr pour Content-Disposition (RFC 5987). */
function filenameOf(title: string, season: string, episode: number, provider: string): string {
  const clean = (value: string) =>
    value
      .replace(/[\\/:*?"<>|\r\n\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100) || "video";
  const label = /^(film|movie)$/i.test(season)
    ? ""
    : (() => {
        const m = /(\d+)/.exec(season);
        return ` S${String(m ? Number(m[1]) : 1).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
      })();
  return `${clean(title)}${label} [${clean(provider)}].mp4`;
}

/** Choisit le meilleur fichier MP4 direct (un HLS est une playlist, pas un fichier téléchargeable). */
function bestFile(streams: StreamResult[]): StreamResult | undefined {
  const direct = streams.filter((s) => s.kind === "mp4");
  // Préférence : hébergeurs sans Referer restrictif, puis ordre des sources (déjà trié par qualité de source).
  return direct.find((s) => !s.referer) ?? direct[0];
}

export const Route = createFileRoute("/api/download")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!hasRequestAccess(request)) {
          return Response.json({ error: "Accès requis" }, { status: 401 });
        }
        const q = new URL(request.url).searchParams;
        const id = q.get("id") ?? "";
        const season = q.get("season") ?? "film";
        const episode = Number(q.get("episode") ?? "1");
        const lang: Lang = q.get("lang") === "sub" ? "sub" : "dub";
        const title = (q.get("title") ?? "").slice(0, 120);
        if (
          !id.includes(":") ||
          !/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(season) ||
          !Number.isInteger(episode) ||
          episode < 1 ||
          episode > 5000
        ) {
          return Response.json({ error: "Paramètres invalides" }, { status: 400 });
        }

        let result = await getStreams({ id, season, episode, lang, title });
        let file = bestFile(result.streams);
        let usedLang = lang;
        // Repli sur l'autre langue si aucun MP4 direct n'est disponible dans celle demandée.
        if (!file) {
          const other: Lang = lang === "dub" ? "sub" : "dub";
          result = await getStreams({ id, season, episode, lang: other, title });
          file = bestFile(result.streams);
          usedLang = other;
        }
        if (!file) {
          return new Response(
            "Aucun fichier MP4 direct n’est disponible pour ce titre (seulement des flux HLS ou intégrés).",
            { status: 422, headers: { "content-type": "text/plain; charset=utf-8" } },
          );
        }

        const headers: Record<string, string> = {
          "User-Agent": USER_AGENT,
          Accept: "video/mp4,*/*",
        };
        if (file.referer && /^https:\/\//i.test(file.referer)) {
          headers.Referer = file.referer;
          headers.Origin = new URL(file.referer).origin;
        }
        const range = request.headers.get("range");
        if (range) headers.Range = range;

        // Le délai ne s'applique qu'à la connexion : un gros fichier peut mettre longtemps à descendre.
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 20000);
        let upstream: Response;
        try {
          upstream = await fetch(file.url, { headers, redirect: "follow", signal: ctl.signal });
        } catch {
          return new Response("Source de téléchargement injoignable", { status: 502 });
        } finally {
          clearTimeout(timer);
        }
        if (!upstream.ok || !upstream.body) {
          return new Response("Source de téléchargement indisponible", { status: 502 });
        }

        const name = filenameOf(title || file.providerName, season, episode, file.providerName);
        const out = new Headers();
        out.set("content-type", upstream.headers.get("content-type") || "video/mp4");
        out.set(
          "content-disposition",
          `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        );
        for (const h of ["content-length", "content-range", "accept-ranges"]) {
          const value = upstream.headers.get(h);
          if (value) out.set(h, value);
        }
        out.set("cache-control", "no-store");
        out.set("x-stream-lang", usedLang);
        return new Response(upstream.body, { status: upstream.status, headers: out });
      },
    },
  },
});
