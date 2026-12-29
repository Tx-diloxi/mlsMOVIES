import { ProgressBar } from "@/components/ui/progress-bar";
import { buttonVariants } from "@/components/ui/button";
import { imageUrl } from "@/lib/image-url";
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Play } from "lucide-react";
import { Lampion } from "@/components/lampion";
import { ResumeLink } from "@/components/resume-link";
import { useLibraryStore } from "@/lib/anime/library-store";
import { weekRecap } from "@/lib/anime/progress";
import type { ResumeItem } from "@/lib/anime/resume";
import { plural } from "@/lib/utils";
import { useHydrated } from "@/lib/use-hydrated";

/** Grande carte de reprise : le dernier épisode ou chapitre commencé, prêt à être relancé. */
export function ResumeCard({ item }: { item: ResumeItem }) {
  return (
    <section className="px-[var(--gutter)]" aria-label="Reprendre">
      <div className="card relative overflow-hidden p-3 sm:p-4 md:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(closest-side,var(--ambient-1),transparent)]"
        />
        <div className="relative flex items-center gap-4 md:gap-6">
          <div className="relative shrink-0">
            <img
              src={imageUrl(item.image)}
              alt=""
              referrerPolicy="no-referrer"
              className="h-24 w-16 rounded-poster bg-elevated object-cover sm:aspect-video sm:h-24 sm:w-auto md:h-28"
            />
            <span className="pointer-events-none absolute inset-0 rounded-poster" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Reprendre</p>
            <p className="card-title mt-1.5 truncate text-[20px] leading-tight md:text-[26px]">
              {item.title}
            </p>
            <p className="mt-1 truncate text-[14px] text-muted">{item.meta}</p>
            {item.ratio > 0 ? (
              <ProgressBar ratio={item.ratio} className="mt-3 h-1 max-w-xs rounded-full" />
            ) : null}
          </div>
          <ResumeLink
            item={item}
            className={buttonVariants({ variant: "accent", className: "shrink-0" })}
          >
            <Play className="size-4 fill-current" />
            <span className="max-sm:sr-only">{item.kind === "scan" ? "Lire" : "Reprendre"}</span>
          </ResumeLink>
        </div>
      </div>
    </section>
  );
}

/** Récap des sept derniers jours : un grand chiffre et deux faits. */
export function RecapCard() {
  const progress = useLibraryStore((s) => s.progress);
  const reading = useLibraryStore((s) => s.reading);
  const hydrated = useHydrated();
  const recap = useMemo(() => weekRecap(progress, reading), [progress, reading]);
  if (!hydrated || recap.episodes + recap.chapters === 0) return null;
  const parts = [
    recap.episodes ? plural(recap.episodes, "épisode") : "",
    recap.chapters ? plural(recap.chapters, "chapitre") : "",
  ].filter(Boolean);
  return (
    <section className="px-[var(--gutter)]" aria-label="Ta semaine">
      <div className="card relative overflow-hidden p-6 md:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -bottom-32 size-[420px] rounded-full bg-[radial-gradient(closest-side,var(--ambient-1),transparent)]"
        />
        <p className="eyebrow">Ta semaine</p>
        <p className="mt-3 max-w-3xl text-[clamp(2.4rem,6vw,5rem)] leading-[0.95] font-semibold [font-family:var(--font-display)] [font-stretch:78%]">
          {parts.join(" et ")}
        </p>
        <p className="mt-4 max-w-xl text-[16px] text-muted md:text-[17px]">
          sur {plural(recap.series, "série")}
          {recap.top && recap.top.count > 1
            ? `, dont ${recap.top.count} de ${recap.top.title}`
            : ""}
          .
        </p>
      </div>
    </section>
  );
}

/** Accueil sans rien à reprendre : Lampion salue, debout dans la lumière. */
export function ResumeEmpty() {
  return (
    <section className="px-[var(--gutter)]" aria-label="Reprendre">
      <div className="relative isolate overflow-hidden rounded-panel bg-elevated shadow-[var(--shadow-border)] max-md:rounded-card">
        <div
          aria-hidden="true"
          className="absolute top-1/2 right-[6%] -z-10 size-[min(70vw,520px)] -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,var(--ambient-1),transparent)]"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-24 -left-16 -z-10 size-[380px] rounded-full bg-[radial-gradient(closest-side,var(--ambient-2),transparent)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 -z-10 h-[34%] bg-brand/85 [clip-path:polygon(0_42%,100%_0,100%_100%,0_100%)]"
        />
        <div className="flex flex-col gap-6 px-6 pt-8 pb-28 md:flex-row md:items-center md:justify-between md:px-12 md:py-12 md:pb-16">
          <div className="max-w-md">
            <p className="eyebrow mb-3">Votre salle</p>
            <h2 className="section-title md:text-[clamp(2rem,3.4vw,3.5rem)]">
              Rien à reprendre pour le moment
            </h2>
            <p className="mt-3 text-[16px] text-muted md:text-[17px]">
              Ouvre un titre pour le suivre : ta progression et ce que tu reprends apparaissent ici.
            </p>
            <Link
              to="/search"
              search={{ q: "" }}
              className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-accent-fg transition-[transform,background-color] duration-[var(--motion-quick)] hover:bg-accent-hover active:scale-[0.97]"
            >
              <Play className="size-4 fill-current" />
              Parcourir le catalogue
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
          <Lampion
            pose="wave"
            label="Lampion, une lanterne de papier orange, salue de la main"
            className="mx-auto h-[220px] w-auto overflow-visible md:mx-0 md:mr-[6%] md:h-[300px]"
          />
        </div>
      </div>
    </section>
  );
}
