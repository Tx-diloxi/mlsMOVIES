import { createFileRoute } from "@tanstack/react-router";
import {
  checkAccessCode,
  hasRequestAccess,
  serializeAccessCookie,
  serializeClearCookie,
  tooManyAttempts,
} from "@/lib/access.server";

export const Route = createFileRoute("/api/access")({
  server: {
    handlers: {
      GET: async ({ request }) =>
        Response.json({ locked: true, authenticated: hasRequestAccess(request) }),

      POST: async ({ request }) => {
        let body: { code?: unknown } = {};
        try {
          body = (await request.json()) as { code?: unknown };
        } catch {
          return Response.json({ ok: false, error: "Requête invalide" }, { status: 400 });
        }
        if (tooManyAttempts(request)) {
          return Response.json(
            { ok: false, error: "Trop de tentatives. Réessaie dans quelques minutes." },
            { status: 429 },
          );
        }
        const code = typeof body.code === "string" ? body.code : "";
        if (!checkAccessCode(code)) {
          return Response.json({ ok: false, error: "Code incorrect" }, { status: 401 });
        }
        return Response.json(
          { ok: true },
          { status: 200, headers: { "set-cookie": serializeAccessCookie() } },
        );
      },

      DELETE: () =>
        Response.json(
          { ok: true },
          { status: 200, headers: { "set-cookie": serializeClearCookie() } },
        ),
    },
  },
});
