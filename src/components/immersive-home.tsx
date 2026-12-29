import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Link } from "@tanstack/react-router";
import { Hero } from "@/components/hero";
import { imageUrl } from "@/lib/image-url";
import type { AnimeCard } from "@/lib/anime/types";

/*
 * Accueil immersif : on traverse un couloir d'affiches en zoomant dans le nom mlsMOVIES,
 * on arrive sur la une (le carrousel), puis la pellicule des films à la une monte par-dessus.
 * Une seule boucle de défilement ; le HTML ne reçoit que transform et opacity ; aucun état
 * React par image (seule la légende de la pellicule change d'état, quand le film change).
 * Sens unique : une fois la une atteinte, le couloir est retiré de la page.
 */

const P = 900; // perspective du couloir, en px
const MOVE_END = 0.6; // fin du travelling dans l'ouverture
const PASS_AT = MOVE_END + 0.06; // au-delà, le couloir est retiré
const RUN_END = 0.82; // fin du défilement de la pellicule

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const map = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Inverse numérique d'une courbe croissante sur [0, 1]. */
const invert = (fn: (t: number) => number, y: number) => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fn(mid) < y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
/** Hauteur de l'ouverture une fois le couloir retiré (la une seule, puis la montée de la pellicule). */
const OPEN_VH = 720;
const OPEN_AFTER_VH = OPEN_VH - PASS_AT * (OPEN_VH - 100);

/**
 * Le couloir ne se joue qu'au premier chargement du site : revenir à l'accueil (la maison du dock,
 * un retour) ouvre directement la une. Un vrai rechargement de la page le rejoue.
 */
let openingPlayed = false;

export function ImmersiveHome({ films, featured }: { films: AnimeCard[]; featured: AnimeCard[] }) {
  const openRef = useRef<HTMLElement>(null);
  const openStage = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLElement>(null);
  const filmStage = useRef<HTMLDivElement>(null);
  // La boucle annonce le film au centre de la pellicule ; seule la légende se met à jour.
  const showCaption = useRef<(index: number) => void>(() => undefined);
  const [skipOpening] = useState(() => openingPlayed);
  // Le couloir : les films, puis une seconde rangée décalée pour rester dense.
  const corridor = useMemo(() => [...films, ...films.slice(10), ...films.slice(0, 10)], [films]);
  const reversed = useMemo(() => [...films].reverse(), [films]);
  const screenImage = featured[0]?.banner || films[0]?.banner;

  useEffect(() => {
    const open = openRef.current;
    const stageA = openStage.current;
    const film = filmRef.current;
    const stageB = filmStage.current;
    if (!open || !stageA || !film || !stageB) return;
    const mobile = () => window.innerWidth <= 640;
    // Le petit nom de l'en-tête lit cette variable (styles.css) : il attend que le grand soit traversé.
    const root = document.documentElement;
    const setBrand = (value: number | null) =>
      value == null
        ? root.style.removeProperty("--brand-reveal")
        : root.style.setProperty("--brand-reveal", value.toFixed(3));

    /* ─── Ouverture ─── */
    const view = stageA.querySelector<HTMLElement>(".im-view")!;
    const world = stageA.querySelector<HTMLElement>(".im-world")!;
    const items = [...stageA.querySelectorAll<HTMLElement>(".im-item[data-i]")];
    const word = stageA.querySelector<HTMLElement>("[data-word]")!;
    const wordText = word.querySelector<HTMLElement>(".im-word")!;
    const screen = stageA.querySelector<HTMLElement>("[data-screen]")!;
    const une = stageA.querySelector<HTMLElement>(".im-une")!;

    let Z = 0;
    let zScreen = 0;
    let camEnd = 0;
    let passed = skipOpening;
    openingPlayed = true;
    const pos: { z: number }[] = [];
    const WORD_Z = () => -Z * 0.1;

    // Positions des scènes dans la page, mesurées à la mise en page (jamais à chaque image).
    const geo = { openTop: 0, openSpan: 1, filmTop: 0, filmSpan: 1 };
    const measure = () => {
      geo.openTop = open.offsetTop;
      geo.openSpan = Math.max(1, open.offsetHeight - window.innerHeight);
      geo.filmTop = film.offsetTop;
      geo.filmSpan = Math.max(1, film.offsetHeight - window.innerHeight);
    };

    const showUne = () => {
      view.style.display = "none";
      une.style.opacity = "1";
      une.style.pointerEvents = "auto";
      une.inert = false;
      setBrand(null);
    };

    const layoutOpen = () => {
      const m = mobile();
      Z = m ? 280 : 360;
      const side = m ? window.innerWidth * 0.34 : Math.min(window.innerWidth * 0.38, 620);
      const PW = m ? 124 : Math.min(Math.max(window.innerWidth * 0.14, 170), 240);
      stageA.style.setProperty("--im-poster-w", `${PW}px`);
      pos.length = 0;
      // Les places des affiches ne dépendent pas de la caméra : écrites une fois ici.
      items.forEach((n, i) => {
        const dir = i % 2 ? 1 : -1;
        const x = dir * side - PW / 2;
        const y =
          (Math.floor(i / 2) % 2 ? 1 : -1) * window.innerHeight * 0.17 +
          (((i * 37) % 5) - 2) * window.innerHeight * 0.02 -
          (PW * 1.5) / 2;
        const z = -(i * Z) - Z * 0.3;
        pos.push({ z });
        n.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateY(${-dir * 24}deg)`;
      });
      zScreen = -(items.length + 2) * Z;
      const SW = window.innerWidth;
      const SH = SW / 2.39;
      screen.style.width = `${SW}px`;
      screen.style.height = `${SH}px`;
      screen.style.transform = `translate3d(${-SW / 2}px, ${-SH / 2}px, ${zScreen}px)`;
      // Au bout du couloir l'écran couvre le cadre : la une prend le relais sans saut.
      const k = Math.max(1, window.innerHeight / SH) * 1.03;
      camEnd = -zScreen + (P - P / k);
      // Le nom tient dans 88 % de la largeur.
      wordText.style.fontSize = "100px";
      wordText.style.fontSize = `${Math.min(300, (100 * window.innerWidth * 0.88) / Math.max(1, wordText.scrollWidth))}px`;
      word.style.transform = `translate3d(-50%, -50%, ${WORD_Z()}px)`;
      if (!passed) view.style.opacity = "1";
    };

    const renderOpen = (p: number, mx: number, my: number) => {
      if (p >= PASS_AT) {
        // Sens unique : on retire le couloir, la page commence désormais à la une.
        const cut = PASS_AT * geo.openSpan;
        open.style.height = `${open.offsetHeight - cut}px`;
        window.scrollTo({ top: Math.max(0, window.scrollY - cut), behavior: "instant" });
        passed = true;
        showUne();
        measure();
        return;
      }
      const cam = easeInOut(map(p, 0, MOVE_END)) * camEnd;
      world.style.transform = `translate3d(${mx * -24}px, ${my * -12}px, ${cam}px) rotateY(${mx * 2.5}deg)`;
      items.forEach((n, i) => {
        const rel = pos[i].z + cam;
        n.style.opacity = String(
          Math.min(clamp(1 + rel / (Z * 10)), 1 - map(rel, P * 0.25, P * 0.7)),
        );
        n.style.visibility = rel > P * 0.75 ? "hidden" : "visible";
      });
      const wrel = WORD_Z() + cam;
      word.style.opacity = String(1 - map(wrel, P * 0.15, P * 0.62));
      word.style.visibility = wrel > P * 0.7 ? "hidden" : "visible";
      setBrand(map(wrel, P * 0.4, P * 0.62));
      screen.style.opacity = String(Math.max(0.4, clamp(1 + (zScreen + cam) / (Z * 9))));
      const show = ease(map(p, MOVE_END - 0.04, MOVE_END + 0.04));
      view.style.visibility = show > 0.99 ? "hidden" : "visible";
      une.style.opacity = String(show);
      const on = show > 0.95;
      une.style.pointerEvents = on ? "auto" : "none";
      une.inert = !on;
    };

    /* ─── Pellicule ─── */
    const head = stageB.querySelector<HTMLElement>(".im-film-head")!;
    const back = stageB.querySelector<HTMLElement>(".im-film-back")!;
    const strip = stageB.querySelector<HTMLElement>(".im-strip")!;
    const frames = [...stageB.querySelectorAll<HTMLElement>(".im-frame")];
    const caption = stageB.querySelector<HTMLElement>(".im-caption");
    const zIndex = frames.map(() => -1);
    const hidden = frames.map(() => false);
    let FW = 0;
    let GAP = 0;
    let PAD = 0;
    let shown = -1;

    const layoutFilm = () => {
      const m = mobile();
      FW = m ? window.innerWidth * 0.42 : Math.min(Math.max(window.innerWidth * 0.14, 170), 250);
      GAP = m ? 14 : 22;
      PAD = window.innerWidth * 0.5;
      const h = FW * 1.5 + 60;
      strip.style.setProperty("--im-frame-w", `${FW}px`);
      strip.style.setProperty("--im-frame-gap", `${GAP}px`);
      strip.style.height = `${h}px`;
      strip.style.marginTop = `${-h / 2}px`;
      strip.style.padding = `0 ${PAD}px`;
      if (caption) caption.style.top = `calc(50% + ${h / 2 + FW * 0.24 + 20}px)`;
    };

    const renderFilm = (p: number, rise: number, mx: number, my: number) => {
      const run = easeInOut(map(p, 0.04, RUN_END));
      const c = run * (frames.length - 1);
      const x = window.innerWidth / 2 - (PAD + c * (FW + GAP) + FW / 2);
      strip.style.transform = `translate3d(${x + mx * -10}px, ${-rise + my * -6}px, 0)`;
      // Seules les images proches du centre changent ; les autres sont cachées une fois.
      frames.forEach((node, i) => {
        const d = i - c;
        const a = Math.abs(d);
        if (a > 7) {
          if (!hidden[i]) {
            node.style.opacity = "0";
            hidden[i] = true;
          }
          return;
        }
        hidden[i] = false;
        const focus = Math.max(0, 1 - a);
        node.style.transform = `perspective(1100px) translateZ(${-a * 60}px) rotateY(${clamp(-d * 14, -40, 40)}deg) scale(${1 + focus * 0.3})`;
        node.style.opacity = String(1 - Math.min(a * 0.13, 0.6));
        const z = 100 - Math.round(a * 10);
        if (z !== zIndex[i]) {
          node.style.zIndex = String(z);
          zIndex[i] = z;
        }
      });
      back.style.transform = `translate3d(${-window.innerWidth * 0.6 + run * window.innerWidth * 0.8 + mx * 4}px, ${-rise}px, 0)`;
      head.style.transform = `translate3d(0, ${-rise}px, 0)`;
      if (caption) caption.style.transform = `translate3d(0, ${-rise}px, 0)`;
      const idx = Math.round(c);
      if (idx !== shown) {
        shown = idx;
        showCaption.current(idx);
      }
    };

    /* ─── Clavier : un élément qui prend le focus est ramené à l'écran ─── */
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const corridorIndex = target.closest<HTMLElement>(".im-item[data-i]")?.dataset.i;
      if (corridorIndex != null && !passed) {
        const cam = clamp((-pos[Number(corridorIndex)].z - P * 0.9) / camEnd);
        window.scrollTo({
          top: geo.openTop + invert(easeInOut, cam) * MOVE_END * geo.openSpan,
          behavior: "instant",
        });
      }
      const frameIndex = frames.indexOf(target);
      if (frameIndex >= 0) {
        const run = frameIndex / Math.max(1, frames.length - 1);
        const p = 0.04 + invert(easeInOut, run) * (RUN_END - 0.04);
        window.scrollTo({ top: geo.filmTop + p * geo.filmSpan, behavior: "instant" });
      }
    };

    /* ─── Boucle : une seule, qui pilote aussi la parallaxe du carrousel intégré ─── */
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const near = (top: number, height: number) =>
      top + height > -window.innerHeight * 0.2 && top < window.innerHeight * 1.2;
    let raf = 0;
    const frame = () => {
      raf = 0;
      pointer.x += (pointer.tx - pointer.x) * 0.1;
      pointer.y += (pointer.ty - pointer.y) * 0.1;
      const y = window.scrollY;
      const openTop = geo.openTop - y;
      if (near(openTop, geo.openSpan + window.innerHeight)) {
        if (!passed) renderOpen(clamp((y - geo.openTop) / geo.openSpan), pointer.x, pointer.y);
        une.style.setProperty("--mx", pointer.x.toFixed(4));
        une.style.setProperty("--my", pointer.y.toFixed(4));
      }
      const filmTop = geo.filmTop - y;
      if (near(filmTop, geo.filmSpan + window.innerHeight)) {
        renderFilm(
          clamp((y - geo.filmTop) / geo.filmSpan),
          Math.max(0, filmTop),
          pointer.x,
          pointer.y,
        );
      }
      if (Math.abs(pointer.tx - pointer.x) > 0.001 || Math.abs(pointer.ty - pointer.y) > 0.001)
        kick();
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (event.clientY / window.innerHeight) * 2 - 1;
      kick();
    };
    const layout = () => {
      layoutOpen();
      layoutFilm();
      measure();
      kick();
    };
    let width = window.innerWidth;
    const onResize = () => {
      // La barre d'adresse mobile change la hauteur sans changer la composition.
      if (Math.abs(window.innerWidth - width) > 40) {
        width = window.innerWidth;
        layout();
      } else {
        measure();
        kick();
      }
    };

    if (passed) showUne();
    layout();
    void document.fonts?.ready.then(layout);
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("scroll", kick);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("focusin", onFocus);
      if (raf) cancelAnimationFrame(raf);
      setBrand(null);
    };
  }, [films.length, skipOpening]);

  return (
    <div data-bleed className="max-md:-mt-[calc(var(--nav-h)+env(safe-area-inset-top))]">
      <section
        ref={openRef}
        className="im-scene"
        style={{ height: `${skipOpening ? OPEN_AFTER_VH : OPEN_VH}vh` }}
        aria-label="Les films à la une"
      >
        <div ref={openStage} className="im-stage">
          <div
            className="im-layer im-view"
            style={{ opacity: 0, display: skipOpening ? "none" : undefined }}
          >
            <div className="im-world">
              {corridor.map((f, i) => {
                const dup = i >= films.length;
                return (
                  <div key={`${f.slug}-${i}`} className="im-item" data-i={i}>
                    <Link
                      to="/title/$id"
                      params={{ id: f.slug }}
                      search={{ title: f.title }}
                      className="im-poster"
                      tabIndex={dup ? -1 : undefined}
                      aria-hidden={dup || undefined}
                      aria-label={dup ? undefined : `${f.title}${f.year ? `, ${f.year}` : ""}`}
                    >
                      <img
                        src={imageUrl(f.image)}
                        alt=""
                        loading={i < 6 ? "eager" : "lazy"}
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                      <span className="im-poster-name">{f.title}</span>
                    </Link>
                  </div>
                );
              })}
              <div className="im-item" data-word>
                <p className="im-word" aria-hidden="true">
                  mlsMOVIES
                </p>
              </div>
              <div className="im-item im-screen" data-screen>
                {screenImage ? (
                  <img src={imageUrl(screenImage)} alt="" referrerPolicy="no-referrer" />
                ) : null}
              </div>
            </div>
          </div>
          <div
            className="im-layer im-une"
            inert={!skipOpening}
            style={skipOpening ? { opacity: 1, pointerEvents: "auto" } : undefined}
          >
            <Hero items={featured} embedded />
          </div>
        </div>
      </section>

      <section
        ref={filmRef}
        className="im-scene relative z-[3]"
        style={{ height: "600vh", marginTop: "-100vh" }}
        aria-labelledby="im-film-title"
      >
        <div ref={filmStage} className="im-stage">
          <div className="im-layer im-film-head">
            <h2 id="im-film-title" className="display-title">
              À la une
            </h2>
            <p className="mt-2 text-[14px] text-subtle">{films.length} films</p>
          </div>
          <div className="im-layer im-film-back" aria-hidden="true">
            {[...reversed, ...reversed].map((f, i) => (
              <img
                key={`${f.slug}-b${i}`}
                src={imageUrl(f.image)}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            ))}
          </div>
          <div className="im-layer im-strip">
            {films.map((f) => (
              <Link
                key={f.slug}
                to="/title/$id"
                params={{ id: f.slug }}
                search={{ title: f.title }}
                className="im-frame"
                aria-label={`${f.title}${f.year ? `, ${f.year}` : ""}`}
              >
                <img
                  src={imageUrl(f.image)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
              </Link>
            ))}
          </div>
          <FilmCaption films={films} register={showCaption} />
        </div>
      </section>
    </div>
  );
}

/** Légende de la pellicule : seul composant qui change quand le film au centre change. */
function FilmCaption({
  films,
  register,
}: {
  films: AnimeCard[];
  register: MutableRefObject<(index: number) => void>;
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    register.current = setIndex;
    return () => {
      register.current = () => undefined;
    };
  }, [register]);
  const film = films[index] ?? films[0];
  if (!film) return null;
  return (
    <p className="im-layer im-caption">
      <Link to="/title/$id" params={{ id: film.slug }} search={{ title: film.title }}>
        <strong className="block text-[clamp(20px,2vw,28px)] leading-tight font-semibold tracking-[-0.02em]">
          {film.title}
        </strong>
        <span className="text-[14px] text-muted">
          {film.year ? `${film.year} · ` : ""}Voir la fiche
        </span>
      </Link>
    </p>
  );
}
