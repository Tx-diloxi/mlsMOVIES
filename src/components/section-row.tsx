import type { ReactNode } from "react";
import { AnimeCard } from "@/components/anime-card";
import { Rail } from "@/components/rail";
import type { HomeSection } from "@/lib/anime/types";

/** Rangée « à la Lume » : titre de section au-dessus, affiches qui défilent en dessous. */
export function EditorialRow({
  title,
  count,
  unit = "titre",
  children,
}: {
  title: string;
  count: number;
  unit?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4 px-[var(--gutter)] pb-3">
        <h2 className="section-title">{title}</h2>
        <p className="shrink-0 text-[13px] text-subtle tabular-nums">
          {count} {unit}
          {count > 1 ? "s" : ""}
        </p>
      </div>
      <Rail label={title}>{children}</Rail>
    </section>
  );
}

/** Top 10 : grands chiffres évidés à gauche de chaque affiche. */
function TopTenRow({ section }: { section: HomeSection }) {
  return (
    <EditorialRow title={section.title} unit="titre" count={section.items.length}>
      {section.items.map((anime, i) => (
        <div key={`${section.id}-${anime.slug}`} className="flex shrink-0 snap-start items-end">
          <span
            aria-hidden="true"
            className="rank-number pointer-events-none relative z-0 -mr-3 translate-y-2 text-[clamp(5.5rem,11vw,9.5rem)] select-none sm:-mr-4"
          >
            {i + 1}
          </span>
          <div className="relative z-10 w-[clamp(142px,11vw,220px)]">
            <AnimeCard anime={anime} fluid />
          </div>
        </div>
      ))}
    </EditorialRow>
  );
}

export function SectionRow({ section }: { section: HomeSection }) {
  if (section.id === "trending") {
    return <TopTenRow section={section} />;
  }
  return (
    <EditorialRow title={section.title} count={section.items.length}>
      {section.items.map((anime) => (
        <div key={`${section.id}-${anime.slug}`} className="snap-start">
          <AnimeCard anime={anime} />
        </div>
      ))}
    </EditorialRow>
  );
}
