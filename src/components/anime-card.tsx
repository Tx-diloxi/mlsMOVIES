import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { CoverImage } from "@/components/cover-image";
import { ResumeLink } from "@/components/resume-link";
import type { ResumeItem } from "@/lib/anime/resume";
import type { AnimeCard as AnimeCardData } from "@/lib/anime/types";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/utils";

const CARD =
  "poster-card group flex flex-col gap-2.5 rounded-card outline-none focus-visible:[&_.poster]:ring-2 focus-visible:[&_.poster]:ring-accent";

export function AnimeCard({
  anime,
  fluid = false,
  landscape = false,
  caption,
  progress,
  resume,
}: {
  anime: AnimeCardData;
  /** Remplit la cellule d'une grille au lieu d'une largeur fixe (rangées horizontales). */
  fluid?: boolean;
  /** Vignette 16:9 façon Apple TV ; sans bannière, l'affiche est posée sur un fond flouté. */
  landscape?: boolean;
  caption?: string;
  /** Avancement 0..1 affiché en barre sous l'affiche. */
  progress?: number;
  /** Si présent, la carte relance cet épisode ou ce chapitre au lieu d'ouvrir la fiche. */
  resume?: ResumeItem;
}) {
  const size = cn(
    CARD,
    fluid
      ? "w-full"
      : landscape
        ? "w-[clamp(240px,22vw,460px)] shrink-0"
        : "w-[clamp(142px,11vw,240px)] shrink-0",
  );
  const ratio = progress ?? resume?.ratio;
  const text = caption ?? anime.caption ?? resume?.caption;
  const hasBanner = Boolean(anime.banner) && anime.banner !== anime.image;
  const body = (
    <>
      <div className="poster relative rounded-poster">
        {landscape ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-poster bg-elevated">
            {hasBanner ? (
              <CoverImage
                src={anime.banner}
                alt=""
                seed={anime.slug}
                className="absolute inset-0 rounded-poster"
              />
            ) : (
              <CoverImage
                src={anime.image}
                alt=""
                seed={anime.slug}
                className="absolute inset-y-0 left-1/2 aspect-[2/3] h-full -translate-x-1/2 rounded-none"
              />
            )}
            <span className="pointer-events-none absolute inset-0 rounded-poster bg-gradient-to-t from-black/55 via-black/5 to-transparent" />
            <span className="pointer-events-none absolute inset-0 rounded-poster outline outline-[0.5px] -outline-offset-[0.5px] outline-white/15" />
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-poster">
            <CoverImage
              src={anime.image}
              alt=""
              seed={anime.slug}
              className="aspect-[2/3] w-full rounded-poster"
            />
            <span className="pointer-events-none absolute inset-0 rounded-poster bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-80" />
          </div>
        )}
        <span className="pointer-events-none absolute inset-0 rounded-poster" />
        <span className="absolute right-3 bottom-3 flex size-11 items-center justify-center rounded-full bg-on-media text-on-media-fg opacity-0 transition-[opacity,transform] duration-[var(--motion-fast)] group-hover:opacity-100 group-focus-visible:opacity-100 max-md:hidden">
          <Play className="ml-0.5 size-[18px] fill-current" />
        </span>
        {ratio ? (
          <ProgressBar
            ratio={ratio}
            className="absolute inset-x-0 bottom-0 h-1 rounded-b-poster bg-black/50"
          />
        ) : null}
      </div>
      <div className="min-w-0 px-0.5">
        <p className="card-title line-clamp-2 text-[15px] leading-[1.3] font-medium transition-colors group-hover:text-accent">
          {anime.title}
        </p>
        {text ? <p className="mt-0.5 truncate text-[13px] text-muted">{text}</p> : null}
      </div>
    </>
  );

  if (resume) {
    return (
      <ResumeLink item={resume} className={size}>
        {body}
      </ResumeLink>
    );
  }
  return (
    <Link
      to="/title/$id"
      params={{ id: anime.slug }}
      search={{ title: anime.title }}
      className={size}
    >
      {body}
    </Link>
  );
}
