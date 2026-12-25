import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Lock } from "lucide-react";
import { Lampion } from "@/components/lampion";
import { Wordmark } from "@/components/lampion";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/access")({
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    next: typeof search.next === "string" && search.next.startsWith("/") ? search.next : undefined,
  }),
  component: AccessPage,
});

function AccessPage() {
  const { next } = Route.useSearch();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Code incorrect");
        return;
      }
      // Une navigation complète recharge les routes avec le nouveau cookie.
      window.location.assign(next || "/");
    } catch {
      setError("Impossible de contacter le serveur. Réessaie.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-5 py-10">
      <div className="card w-full max-w-sm space-y-6 p-7 text-center">
        <Wordmark className="mx-auto h-7 w-auto" />
        <Lampion pose="wave" label="Lampion, curieux" className="mx-auto h-28 w-auto" />
        <div className="space-y-1">
          <h1 className="text-[24px] font-semibold">Accès réservé</h1>
          <p className="text-[14px] text-muted">
            Saisis le code d’accès pour entrer sur mlsMOVIES.
          </p>
        </div>
        <form onSubmit={(e) => void submit(e)} className="space-y-3 text-left">
          <label htmlFor="access-code" className="sr-only">
            Code d’accès
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
            <input
              id="access-code"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              placeholder="Code d’accès"
              className="h-12 w-full rounded-full bg-fill pr-4 pl-12 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
            />
          </div>
          {error ? (
            <p role="alert" className="px-2 text-[13px] text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={busy || !code.trim()} className="w-full">
            {busy ? "Vérification…" : "Entrer"}
            <ArrowRight className="size-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
