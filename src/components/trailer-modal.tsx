import { useEffect, useMemo, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { bestTrailer, rankVideos, type TmdbVideo } from "@/lib/sources/tmdb-shared";
import { cn } from "@/lib/utils";

const LANG_LABEL: Record<TmdbVideo["lang"], string> = {
  VF: "VF",
  VOST: "VOSTFR",
  VO: "VO",
  AUTRE: "Vidéo",
};

const TYPE_LABEL: Record<TmdbVideo["type"], string> = {
  Trailer: "Bande-annonce",
  Teaser: "Teaser",
  Clip: "Extrait",
  Featurette: "Bonus",
  "Behind the Scenes": "Coulisses",
  Other: "Vidéo",
};

/**
 * Modale de bande-annonce : lecteur YouTube sans cookies, choix de la langue
 * (VF en premier quand TMDB la propose, sinon VOSTFR puis VO).
 */
export function TrailerModal({
  open,
  onClose,
  videos,
  title,
}: {
  open: boolean;
  onClose: () => void;
  videos: TmdbVideo[];
  title: string;
}) {
  const ranked = useMemo(() => rankVideos(videos), [videos]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Choix explicite de l'utilisateur, sinon la meilleure bande-annonce (VF d'abord).
  // Remis à zéro à la fermeture : chaque ouverture repart sur la meilleure.
  useEffect(() => {
    if (!open) setActiveKey(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key === "Tab") {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables?.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    window.setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open || !ranked.length || typeof document === "undefined") return null;
  const active = ranked.find((v) => v.key === activeKey) ?? bestTrailer(ranked) ?? ranked[0];

  return createPortal(
    <div
      className="fade-in fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Bande-annonce de ${title}`}
        className="zoom-in relative my-auto w-full max-w-5xl overflow-hidden rounded-panel media-context bg-bg text-fg"
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <p className="eyebrow">Bande-annonce</p>
            <h2 className="mt-1 truncate text-[17px] font-medium sm:text-[20px]">{title}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fermer la bande-annonce"
            className={buttonVariants({
              variant: "subtle",
              size: "icon",
              className: "shrink-0 bg-white/10 text-white hover:bg-white/20",
            })}
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-black">
          <iframe
            key={active.key}
            src={`https://www.youtube-nocookie.com/embed/${active.key}?autoplay=1&hl=fr&rel=0&modestbranding=1`}
            title={`${title} — ${active.title}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 size-full border-0"
          />
        </div>

        {ranked.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto px-4 py-3 sm:px-6 sm:py-4 [scrollbar-width:thin]">
            {ranked.map((video) => {
              const selected = video.key === active.key;
              return (
                <button
                  key={video.key}
                  type="button"
                  onClick={() => setActiveKey(video.key)}
                  aria-pressed={selected}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-left text-[13px] transition-colors",
                    selected
                      ? "bg-on-media text-on-media-fg"
                      : "bg-white/10 text-white/80 hover:bg-white/20 hover:text-white",
                  )}
                >
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide",
                      selected ? "bg-black/15" : "bg-white/10 text-fg",
                    )}
                  >
                    {LANG_LABEL[video.lang]}
                  </span>
                  <span className="max-w-[220px] truncate">
                    {video.title || TYPE_LABEL[video.type]}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
