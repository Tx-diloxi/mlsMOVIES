import { posterTitleSize } from "@/lib/title-size";
import { imageUrl } from "@/lib/image-url";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Film, Info, Play, Star } from "lucide-react";
import { fetchTitle } from "@/lib/anime/functions";
import { ratingLabel, runtimeLabel, tmdbMediaFor, useTmdbExtras } from "@/lib/anime/use-tmdb";
import type { AnimeCard } from "@/lib/anime/types";
import { useSettingsStore } from "@/lib/settings-store";
import { buttonVariants } from "@/components/ui/button";
import { TrailerModal } from "@/components/trailer-modal";
import { cn } from "@/lib/utils";

const SLIDE_MS = 7000;

/** Distance avant de considérer le geste comme un glissement horizontal. */
const DRAG_START = 8;
/** Décélération d'un défilement natif : sert à projeter où le geste s'arrêterait. */
const DECELERATION = 0.998;
const project = (velocity: number) => ((velocity / 1000) * DECELERATION) / (1 - DECELERATION);

/**
 * Grande affiche à la une. Les affiches suivent le doigt ou la souris 1:1, puis se posent là où le
 * geste aurait fini (projection de l'élan) ; le geste reste interruptible. Pastilles pour naviguer.
 */
export function Hero({
  items,
  embedded = false,
}: {
  items: AnimeCard[];
  /** Posé dans une scène épinglée (accueil immersif) : remplit la scène, sans parallaxe de défilement. */
  embedded?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const autoplay = useSettingsStore((s) => s.heroAutoplay);
  const count = items.length;
  const frame = useRef<HTMLDivElement>(null);
  // Profondeur : l'image défile moins vite que la page et suit un peu la souris.
  // Une seule écriture par image, via des variables CSS.
  useEffect(() => {
    const node = frame.current;
    // Intégré à l'accueil immersif : c'est sa boucle qui pose --mx / --my sur le conteneur.
    if (!node || embedded || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const write = () => {
      raf = 0;
      node.style.setProperty(
        "--py",
        `${Math.min(Math.max(window.scrollY, 0), window.innerHeight)}px`,
      );
      pointer.x += (pointer.tx - pointer.x) * 0.1;
      pointer.y += (pointer.ty - pointer.y) * 0.1;
      node.style.setProperty("--mx", pointer.x.toFixed(4));
      node.style.setProperty("--my", pointer.y.toFixed(4));
      if (Math.abs(pointer.tx - pointer.x) > 0.001 || Math.abs(pointer.ty - pointer.y) > 0.001)
        schedule();
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(write);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (event.clientY / window.innerHeight) * 2 - 1;
      schedule();
    };
    write();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("pointermove", onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [embedded]);
  const suppressClick = useRef(false);
  const gesture = useRef<{
    x: number;
    y: number;
    last: { x: number; t: number }[];
    active: boolean;
    id: number;
  } | null>(null);

  useEffect(() => {
    if (!autoplay || hovered || dragging || count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [index, autoplay, hovered, dragging, count]);

  if (!count) return null;
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    gesture.current = {
      x: event.clientX,
      y: event.clientY,
      last: [{ x: event.clientX, t: event.timeStamp }],
      active: false,
      id: event.pointerId,
    };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (!g.active) {
      if (Math.abs(dx) < DRAG_START || Math.abs(dx) < Math.abs(dy)) return;
      g.active = true;
      setDragging(true);
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
    g.last.push({ x: event.clientX, t: event.timeStamp });
    if (g.last.length > 6) g.last.shift();
    // Résistance progressive au-delà des bouts.
    const beyond = (index === 0 && dx > 0) || (index === count - 1 && dx < 0);
    setOffset(beyond ? dx * 0.35 : dx);
  };
  const finish = (event: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    gesture.current = null;
    if (!g.active) return;
    const first = g.last[0];
    const last = g.last[g.last.length - 1];
    const velocity = ((last.x - first.x) / Math.max(1, last.t - first.t)) * 1000;
    const width = frame.current?.clientWidth || 1;
    // Où le geste s'arrêterait, en nombre d'affiches ; au plus une par geste.
    const landing = (offset + project(velocity)) / width;
    const steps = Math.max(-1, Math.min(1, Math.round(-landing)));
    setIndex((i) => clamp(i + steps));
    setOffset(0);
    setDragging(false);
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
  };

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="À la une"
      data-bleed={embedded ? undefined : true}
      className={embedded ? "h-full" : "max-md:-mt-[calc(var(--nav-h)+env(safe-area-inset-top))]"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") setIndex((i) => clamp(i + 1));
        if (event.key === "ArrowLeft") setIndex((i) => clamp(i - 1));
      }}
    >
      <div
        ref={frame}
        className={cn("relative isolate overflow-hidden bg-elevated", embedded && "h-full")}
      >
        <div
          className={cn(
            "flex touch-pan-y select-none",
            embedded && "h-full",
            !dragging &&
              "transition-transform duration-[520ms] ease-[var(--ease-smooth-out)] motion-reduce:duration-0",
          )}
          style={{ transform: `translate3d(calc(${-index * 100}% + ${offset}px), 0, 0)` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onClickCapture={(event) => {
            if (suppressClick.current) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onDragStart={(event) => event.preventDefault()}
        >
          {items.map((item, i) => (
            <div
              key={item.slug}
              className={cn(
                "relative flex w-full shrink-0 flex-col justify-end overflow-hidden",
                embedded ? "h-full" : "min-h-[90svh] md:min-h-[94svh]",
              )}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              <img
                src={imageUrl(item.banner)}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                loading={i === 0 ? "eager" : "lazy"}
                draggable={false}
                className="absolute inset-0 -z-20 size-full object-cover will-change-transform"
                style={{
                  transform:
                    "translate3d(calc(var(--mx, 0) * -18px), calc(var(--py, 0px) * 0.28 + var(--my, 0) * -11px), 0) scale(1.1)",
                }}
              />
              <div className="absolute inset-0 -z-10 hero-scrim" />
              <HeroBody item={item} active={i === index} />
            </div>
          ))}
        </div>

        {count > 1 ? <HeroDots items={items} index={index} setIndex={setIndex} /> : null}
      </div>
    </section>
  );
}

/** Pastilles de navigation : une pastille posée en bas de l'affiche. */
function HeroDots({
  items,
  index,
  setIndex,
}: {
  items: AnimeCard[];
  index: number;
  setIndex: (i: number) => void;
}) {
  return (
    <div
      className="absolute bottom-[calc(var(--dock-h)+14px)] left-[var(--gutter)] flex items-center gap-1 md:bottom-10"
      role="group"
      aria-label="Choisir une affiche"
    >
      {items.map((item, i) => (
        <button
          key={item.slug}
          type="button"
          aria-label={`${item.title}, ${i + 1} sur ${items.length}`}
          aria-current={i === index}
          onClick={() => setIndex(i)}
          className="group flex h-11 items-center px-1"
        >
          <span
            className={cn(
              "block h-[3px] rounded-full transition-[width,background-color] duration-[var(--motion-fast)]",
              i === index ? "w-14 bg-on-media" : "w-6 bg-white/35 group-hover:bg-white/65",
            )}
          />
        </button>
      ))}
    </div>
  );
}

function HeroBody({ item, active }: { item: AnimeCard; active: boolean }) {
  const [trailerOpen, setTrailerOpen] = useState(false);
  const details = useQuery({
    queryKey: ["title", item.slug, item.title],
    queryFn: () => fetchTitle({ data: { id: item.slug, title: item.title } }),
    staleTime: 10 * 60_000,
    enabled: active,
  });
  const tmdb = useTmdbExtras({
    tmdbId: item.tmdbId,
    type: tmdbMediaFor(item.kind),
    title: item.title,
    year: item.year,
    enabled: active,
  });
  const meta = tmdb.data?.meta ?? null;
  const logo = item.logo ?? tmdb.data?.logo ?? undefined;
  const overview = meta?.overview?.trim() || details.data?.description || "";
  const hasTrailer = Boolean(meta?.videos.length);
  const rating = ratingLabel(meta?.rating);
  const runtime = runtimeLabel(meta?.runtime);
  const year = meta?.year ?? item.year;
  const kindLabel =
    item.kind === "movie"
      ? "Film"
      : item.kind === "anime"
        ? "Anime"
        : item.kind === "series"
          ? "Série"
          : "Sélection";
  const genres = (meta?.genres ?? []).slice(0, 2);
  const seasons = details.data?.seasons.filter((s) => s.kind !== "scan").length ?? 0;
  const sources = details.data?.siblings.length ?? 0;
  const fallbackMeta = [
    seasons ? `${seasons} saison${seasons > 1 ? "s" : ""}` : "",
    sources > 1 ? `${sources} sources` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  // Un seul bloc en bas à gauche, comme Lume : logo, ligne d'infos, synopsis court, actions.
  const facts = [genres.join(", "), year ? String(year) : "", runtime].filter(Boolean);
  return (
    <div className="media-context relative mx-auto w-full max-w-[1440px] px-[var(--gutter)] pt-36 pb-[calc(var(--dock-h)+64px)] md:pb-40">
      <div className="max-w-[620px]">
        <p className="eyebrow mb-4">À la une · {kindLabel}</p>
        {logo ? (
          <>
            <h1 className="sr-only">{item.title}</h1>
            <img
              src={imageUrl(logo)}
              alt=""
              referrerPolicy="no-referrer"
              className="max-h-[clamp(72px,10vw,140px)] max-w-[min(100%,520px)] object-contain object-left"
            />
          </>
        ) : (
          <h1 className={cn("leading-[0.9] text-balance text-white", posterTitleSize(item.title))}>
            {item.title}
          </h1>
        )}

        <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[15px] text-white/80">
          {meta?.certification ? (
            <span className="inline-flex h-6 items-center rounded-[5px] px-1.5 text-[12px] font-semibold text-white/90 ring-1 ring-white/45">
              {meta.certification}
            </span>
          ) : null}
          {facts.map((value, i) => (
            <span key={`${value}-${i}`} className="flex items-center gap-2.5">
              {i > 0 ? <span className="text-white/35">·</span> : null}
              <span>{value}</span>
            </span>
          ))}
          {rating ? (
            <span className="flex items-center gap-1.5">
              {facts.length ? <span className="text-white/35">·</span> : null}
              <Star className="size-3.5 fill-current" />
              <span className="tabular-nums">{rating}</span>
            </span>
          ) : null}
        </p>

        {overview ? (
          <p className="mt-4 line-clamp-2 text-[15px] leading-relaxed text-white/80 sm:text-[16px]">
            {overview}
          </p>
        ) : fallbackMeta ? (
          <p className="mt-4 text-[15px] text-white/75">{fallbackMeta}</p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/title/$id"
            params={{ id: item.slug }}
            search={{ title: item.title }}
            className={cn(buttonVariants({ variant: "accent", size: "lg" }))}
          >
            <Play className="size-[18px] fill-current" />
            Regarder
          </Link>
          {hasTrailer ? (
            <button
              type="button"
              onClick={() => setTrailerOpen(true)}
              className={cn(buttonVariants({ variant: "subtle", size: "lg" }))}
            >
              <Film className="size-[18px]" />
              Bande-annonce
            </button>
          ) : null}
          <Link
            to="/title/$id"
            params={{ id: item.slug }}
            search={{ title: item.title }}
            aria-label="Voir la fiche"
            className={cn(buttonVariants({ variant: "subtle", size: "icon" }), "h-12 w-12")}
          >
            <Info className="size-[18px]" />
          </Link>
        </div>
      </div>

      <TrailerModal
        open={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        videos={meta?.videos ?? []}
        title={item.title}
      />
    </div>
  );
}
