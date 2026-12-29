import { useMemo, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Mic, Film, Tv } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/skeleton";
import { imageUrl } from "@/lib/image-url";
import { useTmdbPerson } from "@/lib/anime/use-tmdb";
import { tmdbRef } from "@/lib/sources/tmdb-shared";
import type { TmdbPersonCredit } from "@/lib/sources/tmdb-shared";

export const Route = createFileRoute("/person/$id")({
  validateSearch: (search: Record<string, unknown>) => ({
    name: typeof search.name === "string" ? search.name : "",
  }),
  component: PersonPage,
});

type CreditFilter = "all" | "movie" | "tv" | "voice";

const FILTERS: { id: CreditFilter; label: string }[] = [
  { id: "all", label: "Tout" },
  { id: "movie", label: "Films" },
  { id: "tv", label: "Séries" },
  { id: "voice", label: "Voix" },
];

const BIO_PREVIEW_CHARS = 520;

function matches(credit: TmdbPersonCredit, filter: CreditFilter): boolean {
  if (filter === "all") return true;
  if (filter === "voice") return credit.voice;
  return credit.media === filter;
}

function PersonPage() {
  const { id } = Route.useParams();
  const { name: nameHint } = Route.useSearch();
  const router = useRouter();
  const person = useTmdbPerson(Number(id));
  const [filter, setFilter] = useState<CreditFilter>("all");
  const [bioOpen, setBioOpen] = useState(false);

  const data = person.data;
  const credits = useMemo(
    () =>
      [...(data?.credits ?? [])].sort(
        (a, b) => (b.year ?? 0) - (a.year ?? 0) || (b.votes ?? 0) - (a.votes ?? 0),
      ),
    [data],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [f.id, credits.filter((c) => matches(c, f.id)).length]),
      ) as Record<CreditFilter, number>,
    [credits],
  );
  const visible = credits.filter((c) => matches(c, filter));
  const bio = data?.bio ?? "";
  const longBio = bio.length > BIO_PREVIEW_CHARS;

  return (
    <div className="mx-auto w-full max-w-6xl px-[var(--gutter)] pt-[calc(var(--chrome-h)-1rem)] pb-24 max-md:pt-6">
      <Button
        variant="subtle"
        size="sm"
        onClick={() =>
          window.history.length > 1 ? router.history.back() : void router.navigate({ to: "/" })
        }
      >
        <ArrowLeft className="size-4" />
        Retour
      </Button>

      <header className="mt-6 grid items-center gap-6 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-10">
        <div className="size-36 overflow-hidden rounded-full bg-elevated sm:size-[180px]">
          {data?.photo ? (
            <img
              src={imageUrl(data.photo)}
              alt={data.name}
              decoding="async"
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          ) : person.isPending ? (
            <Skeleton className="size-full" />
          ) : null}
        </div>

        <div className="min-w-0">
          <h1 className="display-title">{data?.name || nameHint || "Acteur"}</h1>
          {data ? (
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-muted">
              {data.department ? <Meta label="Métier" value={data.department} /> : null}
              {data.birthday ? <Meta label="Naissance" value={data.birthday} /> : null}
              {data.deathday ? <Meta label="Décès" value={data.deathday} /> : null}
              {data.birthplace ? <Meta label="Lieu" value={data.birthplace} /> : null}
            </dl>
          ) : null}

          {person.isPending ? (
            <div className="mt-6 space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ) : bio ? (
            <div className="mt-6 max-w-2xl">
              <p className="text-[15px] leading-relaxed whitespace-pre-line text-muted">
                {bioOpen || !longBio ? bio : `${bio.slice(0, BIO_PREVIEW_CHARS).trimEnd()}…`}
              </p>
              {longBio ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2 -ml-4"
                  onClick={() => setBioOpen(!bioOpen)}
                >
                  {bioOpen ? "Réduire" : "Lire la suite"}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      <section aria-label="Filmographie" className="mt-14">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <h2 className="section-title">Filmographie</h2>
          {data ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer la filmographie">
              {FILTERS.filter((f) => f.id === "all" || counts[f.id] > 0).map((f) => (
                <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label} · {counts[f.id]}
                </Chip>
              ))}
            </div>
          ) : null}
        </div>

        {person.isPending ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-[72px] w-full rounded-card" />
            ))}
          </div>
        ) : !data ? (
          <p className="text-[15px] text-muted">Fiche indisponible pour le moment</p>
        ) : visible.length === 0 ? (
          <p className="text-[15px] text-muted">Aucun titre dans cette catégorie</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((credit) => (
              <CreditRow key={`${credit.media}-${credit.id}`} credit={credit} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="text-subtle">{label}</dt>
      <dd className="text-fg">{value}</dd>
    </div>
  );
}

function CreditRow({ credit }: { credit: TmdbPersonCredit }) {
  const Icon = credit.voice ? Mic : credit.media === "tv" ? Tv : Film;
  return (
    <li>
      <Link
        to="/title/$id"
        params={{ id: tmdbRef(credit.media, credit.id) }}
        search={{ title: credit.title }}
        className="surface-soft flex min-h-[72px] items-center gap-4 rounded-card p-3 transition-colors duration-[var(--motion-quick)] hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:outline-none"
      >
        <span className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xs bg-elevated text-subtle">
          {credit.poster ? (
            <img
              src={imageUrl(credit.poster)}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          ) : (
            <Icon className="size-4" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-1 text-[15px] font-medium">{credit.title}</span>
          <span className="line-clamp-1 text-[13px] text-muted">
            {[
              credit.year,
              credit.voice ? "Voix" : credit.media === "tv" ? "Série" : "Film",
              credit.role,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </Link>
    </li>
  );
}
