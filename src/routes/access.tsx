import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { Lampion, Wordmark } from "@/components/lampion";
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
    <div className="relative isolate flex min-h-[100dvh] items-center justify-center overflow-hidden px-5 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "radial-gradient(900px 620px at 18% 12%, var(--ambient-1), transparent 62%), radial-gradient(760px 560px at 88% 88%, var(--ambient-2), transparent 64%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--ambient-1),transparent)] blur-2xl"
      />

      <div className="grid w-full max-w-[1180px] items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,440px)] lg:gap-20">
        <section className="hidden lg:flex lg:min-h-[560px] lg:flex-col lg:justify-between">
          <Wordmark className="h-8 w-auto" />
          <div>
            <p className="eyebrow mb-4 flex items-center gap-2">
              <span className="inline-block h-px w-8 bg-accent" />
              Salle privée
            </p>
            <p className="display-title">
              La séance
              <br />
              commence ici.
            </p>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-muted">
              Films, séries, animes et TV en direct. Tes favoris, ta progression et tes réglages
              restent sur cet appareil.
            </p>
          </div>
          <div className="relative flex items-end justify-between gap-6">
            <div className="flex items-center gap-3 text-[13px] text-subtle">
              <ShieldCheck className="size-4 text-accent" />
              Accès protégé par code partagé
            </div>
            <Lampion
              pose="wave"
              label="Lampion, une lanterne de papier orange, salue de la main"
              className="h-36 w-auto overflow-visible"
            />
          </div>
        </section>

        <section className="glass-strong relative mx-auto w-full max-w-[440px] overflow-hidden rounded-panel p-7 sm:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-[radial-gradient(closest-side,var(--ambient-1),transparent)]"
          />
          <div className="relative">
            <div className="flex items-center justify-between gap-4 lg:hidden">
              <Wordmark className="h-7 w-auto" />
              <Lampion
                pose="wave"
                label="Lampion, curieux"
                className="h-20 w-auto overflow-visible"
              />
            </div>

            <span className="mt-6 flex size-12 items-center justify-center rounded-full bg-fill text-accent ring-1 ring-border lg:mt-0">
              <Lock className="size-5" />
            </span>
            <p className="eyebrow mt-5">Accès privé</p>
            <h1 className="section-title mt-2 text-[clamp(2rem,5vw,2.75rem)]">Accès réservé</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">
              Saisis le code d’accès pour entrer sur mlsMOVIES.
            </p>

            <form onSubmit={(e) => void submit(e)} className="mt-7 space-y-3 text-left">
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
                  className="h-12 w-full rounded-full bg-fill pr-4 pl-12 text-[16px] text-fg shadow-[inset_0_0_0_1px_var(--color-border)] outline-none transition-shadow placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent/70"
                />
              </div>
              {error ? (
                <p
                  role="alert"
                  className="rounded-2xl bg-danger/10 px-4 py-2.5 text-[13px] font-medium text-danger"
                >
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                variant="accent"
                size="lg"
                disabled={busy || !code.trim()}
                className="w-full"
              >
                {busy ? "Vérification…" : "Entrer"}
                <ArrowRight className="size-4" />
              </Button>
            </form>

            <p className="mt-5 flex items-center justify-center gap-2 text-center text-[12px] text-subtle">
              <ShieldCheck className="size-3.5" />
              Cookie sécurisé · 30 jours sur cet appareil
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
