import { ProgressBar } from "@/components/ui/progress-bar";
import { imageUrl } from "@/lib/image-url";
import { useMemo } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { useLibraryStore } from "@/lib/anime/library-store";
import { resumeItems, resumeTarget } from "@/lib/anime/resume";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * Barre flottante : le dernier épisode commencé, sa progression et un bouton pour reprendre.
 * Masquée sur la lecture, sur l'accueil (qui a sa propre carte) et tant qu'il n'y a rien à reprendre.
 */
export function ResumeBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const progress = useLibraryStore((s) => s.progress);
  const hydrated = useHydrated();
  const reading = useLibraryStore((s) => s.reading);
  const last = useMemo(() => resumeItems(progress, reading)[0], [progress, reading]);
  const visible = hydrated && Boolean(last) && pathname !== "/watch" && pathname !== "/";

  if (!visible || !last) return null;

  return (
    <Link
      {...resumeTarget(last)}
      data-chrome
      className="glass-strong fixed inset-x-4 bottom-28 z-30 mx-auto flex max-w-[540px] items-center gap-3 overflow-hidden rounded-full p-2 pr-3 transition-[transform,background-color] duration-[var(--motion-quick)] hover:-translate-y-0.5 active:scale-[0.98] max-md:hidden"
    >
      <img
        src={imageUrl(last.image)}
        alt=""
        referrerPolicy="no-referrer"
        className="size-11 shrink-0 rounded-full bg-elevated object-cover ring-1 ring-white/15"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium">{last.title}</span>
        <span className="block truncate text-[13px] text-muted">{last.meta}</span>
      </span>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
        <Play className="ml-0.5 size-5 fill-current" />
      </span>
      <ProgressBar
        ratio={last.ratio}
        className="absolute inset-x-8 bottom-1.5 h-[3px] rounded-full bg-fill"
      />
    </Link>
  );
}
