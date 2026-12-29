import { APP, CHANNELS, FILMS, ROWS, SLIDES } from "./data.js";

/* Une seule boucle de défilement ; le HTML ne reçoit que transform et opacity. */

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
const params = new URLSearchParams(location.search);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Essai de police du nom : ?font=monoton|diplomata|diplomata-sc|sigmar|menbere-300|menbere-700|uncial
const BRAND_FONTS = {
  monoton: ["'Monoton', sans-serif", 400],
  diplomata: ["'Diplomata', serif", 400],
  "diplomata-sc": ["'Diplomata SC', serif", 400],
  sigmar: ["'Sigmar One', sans-serif", 400],
  "menbere-300": ["'Menbere', sans-serif", 300],
  "menbere-700": ["'Menbere', sans-serif", 700],
  uncial: ["'Uncial Antiqua', serif", 400],
};
const brandFont = BRAND_FONTS[params.get("font") ?? ""];
if (brandFont) {
  document.documentElement.style.setProperty("--brand-font", brandFont[0]);
  document.documentElement.style.setProperty("--brand-weight", String(brandFont[1]));
}

/* ─────────── Outils ─────────── */

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const map = (v, a, b) => clamp((v - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Inverse numérique d'une courbe croissante sur [0, 1]. */
const invert = (fn, y) => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fn(mid) < y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
const el = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isMobile = () => innerWidth <= 640;

const ICON = {
  play: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>`,
  film: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>`,
  next: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>`,
};
const LANG = { VF: "VF", VOST: "VOSTFR", VO: "VO" };

function progress(section) {
  if (reduced) return 1;
  const span = section.offsetHeight - innerHeight;
  return clamp((scrollY - section.offsetTop) / span);
}
/** Position de défilement qui donne la progression `p` dans une scène. */
const scrollFor = (section, p) => section.offsetTop + p * (section.offsetHeight - innerHeight);

/* Pointeur lissé, partagé par toutes les scènes : le proche bouge plus que le loin. */
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType !== "mouse") return;
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
    kick();
  },
  { passive: true },
);

/* ─────────── Bande-annonce ─────────── */

const dialog = document.getElementById("trailer");
const trailerBox = document.getElementById("trailer-frame");
const trailerLabel = document.getElementById("trailer-label");
function openTrailer(slide) {
  const t = slide.trailer;
  trailerLabel.textContent = `${slide.title} · bande-annonce ${LANG[t.lang] ?? ""}`.trim();
  trailerBox.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${t.key}?autoplay=1&hl=fr&rel=0" title="Bande-annonce de ${esc(slide.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  dialog.showModal();
}
document.getElementById("trailer-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  trailerBox.innerHTML = "";
  carousel?.resume();
});

/* ─────────── Carrousel « À la une » ─────────── */

const DURATION = 8000;

function buildCarousel() {
  const root = el(`<div class="layer carousel" id="une" role="region" aria-roledescription="carrousel" aria-label="À la une" tabindex="-1"></div>`);
  const slides = SLIDES.map((s, i) => {
    const node = el(`
      <article class="car-slide" aria-roledescription="diapositive" aria-label="${i + 1} sur ${SLIDES.length} : ${esc(s.title)}">
        <div class="car-media"><img class="cover" src="${s.backdrop}" alt="" ${i ? 'loading="lazy"' : ""} /></div>
        <div class="car-veil"></div>
        <div class="car-body">
          <p class="eyebrow">À la une</p>
          <h2 class="car-title"><img class="car-logo" src="${s.logo}" alt="${esc(s.title)}" /></h2>
          <ul class="car-meta">${s.meta.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
          <p class="car-tag">${esc(s.tagline)}</p>
          ${s.overview ? `<p class="car-text">${esc(s.overview)}</p>` : ""}
          <div class="actions">
            <a class="btn btn-primary" href="${s.href}">${ICON.play}Regarder</a>
            ${s.trailer ? `<button type="button" class="btn btn-quiet" data-i="${i}">${ICON.film}Bande-annonce${LANG[s.trailer.lang] ? ` ${LANG[s.trailer.lang]}` : ""}</button>` : ""}
          </div>
        </div>
      </article>`);
    root.append(node);
    return node;
  });
  const ctrl = el(`
    <div class="car-ctrl">
      <button type="button" class="btn btn-quiet btn-round" data-step="-1" aria-label="Film précédent">${ICON.prev}</button>
      <div class="car-dots">${SLIDES.map((s, i) => `<button type="button" class="car-dot" data-go="${i}" aria-label="${esc(s.title)}"><i></i></button>`).join("")}</div>
      <button type="button" class="btn btn-quiet btn-round" data-step="1" aria-label="Film suivant">${ICON.next}</button>
    </div>`);
  root.append(ctrl, el(`<p class="sr" aria-live="polite" id="car-live"></p>`));
  const dots = [...ctrl.querySelectorAll(".car-dot")];
  const live = root.querySelector("#car-live");
  const media = slides.map((s) => s.querySelector(".car-media"));

  let index = 0;
  let started = performance.now();
  let pausedAt = 0;
  let hover = false;
  let focusIn = false;
  let visible = false;
  let raf = 0;

  const go = (i, announce = true) => {
    index = (i + SLIDES.length) % SLIDES.length;
    slides.forEach((s, k) => {
      s.classList.toggle("on", k === index);
      s.inert = k !== index;
    });
    dots.forEach((d, k) => d.setAttribute("aria-current", String(k === index)));
    started = performance.now();
    pausedAt = 0;
    if (announce) live.textContent = `${index + 1} sur ${SLIDES.length} : ${SLIDES[index].title}`;
    tick();
  };
  const playing = () => visible && !hover && !focusIn && !dialog.open && !document.hidden && !reduced;
  // Le minuteur avance seulement quand on peut voir la diapositive.
  function tick() {
    cancelAnimationFrame(raf);
    const now = performance.now();
    if (!playing()) {
      if (!pausedAt) pausedAt = now;
      dots[index].style.setProperty("--fill", String(clamp((pausedAt - started) / DURATION)));
      return;
    }
    if (pausedAt) {
      started += now - pausedAt;
      pausedAt = 0;
    }
    const t = (now - started) / DURATION;
    dots[index].style.setProperty("--fill", String(clamp(t)));
    if (t >= 1) go(index + 1, false);
    else raf = requestAnimationFrame(tick);
  }

  root.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest("button") : null;
    if (!b) return;
    if (b.dataset.step) go(index + Number(b.dataset.step));
    else if (b.dataset.go) go(Number(b.dataset.go));
    else if (b.dataset.i) openTrailer(SLIDES[Number(b.dataset.i)]);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") go(index + 1);
    if (e.key === "ArrowLeft") go(index - 1);
  });
  root.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") {
      hover = true;
      tick();
    }
  });
  root.addEventListener("pointerleave", () => {
    hover = false;
    tick();
  });
  root.addEventListener("focusin", () => {
    focusIn = true;
    tick();
  });
  root.addEventListener("focusout", (e) => {
    if (!root.contains(e.relatedTarget)) {
      focusIn = false;
      tick();
    }
  });
  document.addEventListener("visibilitychange", tick);
  // Glisser horizontal (doigt ou souris) : un film de plus ou de moins.
  let down = null;
  root.addEventListener("pointerdown", (e) => {
    if (e.target instanceof Element && e.target.closest("a, button")) return;
    down = { x: e.clientX, y: e.clientY };
  });
  root.addEventListener("pointerup", (e) => {
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    down = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
  });

  go(0, false);

  return {
    root,
    /** Appelé par la boucle : visibilité (0 à 1) et parallaxe du film affiché. */
    render(show) {
      root.style.opacity = String(show);
      const on = show > 0.95;
      root.style.pointerEvents = on ? "auto" : "none";
      root.inert = !on;
      if (on !== visible) {
        visible = on;
        tick();
      }
      // L'image du film suit la souris, un peu ; le texte reste posé.
      media[index].style.transform = `translate3d(${pointer.x * -18}px, ${pointer.y * -11}px, 0) scale(1.02)`;
    },
    resume: tick,
  };
}

let carousel = null;

/* ─────────── Ouverture : le couloir d'affiches jusqu'à la une ─────────── */

function buildOpening(stage, section) {
  const P = 900;
  // Les 20 films, puis une seconde rangée décalée pour que le couloir reste dense.
  const items = [...FILMS, ...FILMS.slice(10), ...FILMS.slice(0, 10)];
  const view = el(`<div class="layer c-view"><div class="c-world"></div></div>`);
  const world = view.firstElementChild;
  stage.append(view);

  const nodes = items.map((f, i) => {
    const dup = i >= FILMS.length;
    const n = el(`<div class="c-item"><a class="c-link" href="${f.href}" ${dup ? 'tabindex="-1" aria-hidden="true"' : `aria-label="${esc(f.title)}, ${f.year}"`}>
        <img src="${f.poster}" alt="" loading="${i < 6 ? "eager" : "lazy"}" decoding="async" />
        <span class="c-name">${esc(f.title)}</span>
      </a></div>`);
    world.append(n);
    return n;
  });
  const screen = el(`<div class="c-item c-screen"><img class="cover" src="${SLIDES[0].backdrop}" alt="" /></div>`);
  world.append(screen);

  // Pas de phrase : le nom, posé dans le couloir, qu'on traverse avec les affiches.
  const word = el(`<div class="c-item"><h1 class="c-word">mlsMOVIES</h1></div>`);
  world.append(word);

  carousel = buildCarousel();
  stage.append(carousel.root);

  let Z = 0;
  let side = 0;
  let PW = 0;
  let SW = 0;
  let SH = 0;
  let zScreen = 0;
  let camEnd = 0;
  const pos = [];
  const layout = () => {
    const m = isMobile();
    Z = m ? 280 : 360;
    side = m ? innerWidth * 0.34 : Math.min(innerWidth * 0.38, 620);
    PW = m ? 124 : Math.min(Math.max(innerWidth * 0.14, 170), 240);
    stage.style.setProperty("--poster-w", `${PW}px`);
    pos.length = 0;
    items.forEach((_, i) => {
      const dir = i % 2 ? 1 : -1;
      pos.push({
        x: dir * side - PW / 2,
        y: (Math.floor(i / 2) % 2 ? 1 : -1) * innerHeight * 0.17 + (((i * 37) % 5) - 2) * innerHeight * 0.02 - (PW * 1.5) / 2,
        z: -(i * Z) - Z * 0.3,
        r: -dir * 24,
      });
    });
    zScreen = -(items.length + 2) * Z;
    SW = innerWidth;
    SH = SW / 2.39;
    screen.style.width = `${SW}px`;
    screen.style.height = `${SH}px`;
    // Au bout du couloir, l'écran couvre le cadre : la une prend le relais sans saut.
    const k = Math.max(1, innerHeight / SH) * 1.03;
    camEnd = -zScreen + (P - P / k);
  };
  layout();

  const MOVE_END = 0.6;
  const PASS_AT = MOVE_END + 0.06;
  const brand = document.querySelector(".wordmark");
  let passed = false;
  // Clavier : une affiche qui prend le focus est amenée devant la caméra.
  nodes.forEach((n, i) => {
    if (i >= FILMS.length) return;
    n.querySelector("a").addEventListener("focus", () => {
      const cam = clamp((-pos[i].z - P * 0.9) / camEnd);
      scrollTo({ top: scrollFor(section, invert(easeInOut, cam) * MOVE_END), behavior: "instant" });
    });
  });

  return (p) => {
    // Sens unique : une fois la une atteinte, le couloir est retiré de la page.
    // On remonte ensuite seulement jusqu'à la une, et on descend vers la pellicule.
    if (!passed && !reduced && p >= PASS_AT) {
      const cut = PASS_AT * (section.offsetHeight - innerHeight);
      section.style.height = `${section.offsetHeight - cut}px`;
      scrollTo({ top: Math.max(0, scrollY - cut), behavior: "instant" });
      passed = true;
      view.remove();
    }
    if (passed) {
      brand.style.opacity = "1";
      carousel.render(1);
      return;
    }
    const move = easeInOut(map(p, 0, MOVE_END));
    const cam = move * camEnd;
    const mx = pointer.x;
    const my = pointer.y;
    world.style.transform = `translate3d(${mx * -24}px, ${my * -12}px, ${cam}px) rotateY(${mx * 2.5}deg)`;

    nodes.forEach((n, i) => {
      const q = pos[i];
      const rel = q.z + cam;
      const fog = clamp(1 + rel / (Z * 10));
      const pass = 1 - map(rel, P * 0.25, P * 0.7);
      n.style.transform = `translate3d(${q.x}px, ${q.y}px, ${q.z}px) rotateY(${q.r}deg)`;
      n.style.opacity = String(Math.min(fog, pass));
      n.style.visibility = rel > P * 0.75 ? "hidden" : "visible";
    });
    screen.style.transform = `translate3d(${-SW / 2}px, ${-SH / 2}px, ${zScreen}px)`;
    screen.style.opacity = String(Math.max(0.4, clamp(1 + (zScreen + cam) / (Z * 9))));

    const wz = -Z * 0.1;
    const wrel = wz + cam;
    word.style.transform = `translate3d(-50%, -50%, ${wz}px)`;
    word.style.opacity = String(1 - map(wrel, P * 0.15, P * 0.62));
    word.style.visibility = wrel > P * 0.7 ? "hidden" : "visible";
    // Le petit nom de l'en-tête attend que le grand soit traversé.
    brand.style.opacity = String(map(wrel, P * 0.4, P * 0.62));

    const show = ease(map(p, MOVE_END - 0.04, MOVE_END + 0.04));
    view.style.visibility = show > 0.99 ? "hidden" : "visible";
    carousel.render(show);
  };
}

/* ─────────── Pellicule : les 20 films à la une ─────────── */

function buildFilm(stage, section) {
  const back = [...FILMS].reverse();
  stage.append(
    el(`<div class="layer f-head"><h2 class="display">À la une</h2><p class="f-count">${FILMS.length} films</p></div>`),
    el(`<div class="layer f-back" aria-hidden="true">${[...back, ...back].map((f) => `<img src="${f.poster}" alt="" loading="lazy" />`).join("")}</div>`),
    el(`<div class="layer f-strip">${FILMS.map(
      (f) => `<a class="f-frame" href="${f.href}" aria-label="${esc(f.title)}, ${f.year}"><img src="${f.poster}" alt="" loading="lazy" decoding="async" /></a>`,
    ).join("")}</div>`),
    el(`<p class="layer f-caption"><a href="#"><strong></strong><span></span></a></p>`),
  );
  const $ = (s) => stage.querySelector(s);
  const head = $(".f-head");
  const backRow = $(".f-back");
  const strip = $(".f-strip");
  const frames = [...stage.querySelectorAll(".f-frame")];
  const caption = $(".f-caption");
  const capLink = $(".f-caption a");
  const capT = $(".f-caption strong");
  const capY = $(".f-caption span");

  let FW = 0;
  let GAP = 0;
  let PAD = 0;
  const layout = () => {
    FW = isMobile() ? innerWidth * 0.42 : Math.min(Math.max(innerWidth * 0.14, 170), 250);
    GAP = isMobile() ? 14 : 22;
    PAD = innerWidth * 0.5;
    const h = FW * 1.5 + 60;
    strip.style.setProperty("--frame-w", `${FW}px`);
    strip.style.setProperty("--frame-gap", `${GAP}px`);
    strip.style.height = `${h}px`;
    strip.style.marginTop = `${-h / 2}px`;
    strip.style.padding = `0 ${PAD}px`;
    // Légende et fin juste sous la bande (l'image du centre grossit de 30 %).
    const below = `calc(50% + ${h / 2 + FW * 0.24 + 20}px)`;
    caption.style.top = below;
  };
  layout();

  const RUN_END = 0.82;
  frames.forEach((f, i) => {
    f.addEventListener("focus", () => {
      const run = i / (FILMS.length - 1);
      scrollTo({ top: scrollFor(section, invert(easeInOut, run) * RUN_END), behavior: "instant" });
    });
  });

  let shown = -1;
  return (p) => {
    // Pendant que le panneau monte sur la une, la pellicule reste calée sur l'écran.
    const rise = Math.max(0, section.getBoundingClientRect().top);
    stage.style.setProperty("--rise", `${rise}px`);

    const run = easeInOut(map(p, 0.04, RUN_END));
    const c = run * (FILMS.length - 1);
    const x = innerWidth / 2 - (PAD + c * (FW + GAP) + FW / 2);
    strip.style.transform = `translate3d(${x + pointer.x * -10}px, ${-rise + pointer.y * -6}px, 0)`;

    frames.forEach((node, i) => {
      const d = i - c;
      const a = Math.abs(d);
      if (a > 7) {
        node.style.opacity = "0";
        return;
      }
      const focus = Math.max(0, 1 - a);
      node.style.transform = `perspective(1100px) translateZ(${-a * 60}px) rotateY(${clamp(-d * 14, -40, 40)}deg) scale(${1 + focus * 0.3})`;
      node.style.opacity = String(1 - Math.min(a * 0.13, 0.6));
      node.style.zIndex = String(100 - Math.round(a * 10));
    });

    backRow.style.transform = `translate3d(${-innerWidth * 0.6 + run * innerWidth * 0.8 + pointer.x * 4}px, ${-rise}px, 0)`;
    head.style.transform = `translate3d(0, ${-rise}px, 0)`;

    const idx = Math.round(c);
    if (idx !== shown) {
      shown = idx;
      const f = FILMS[idx];
      capLink.href = f.href;
      capT.textContent = f.title;
      capY.textContent = `${f.year} · Voir la fiche`;
    }
    caption.style.transform = `translate3d(0, ${-rise}px, 0)`;
  };
}

/* ─────────── Boucle ─────────── */

const open = document.getElementById("ouverture");
const brandMark = document.querySelector(".wordmark");
const film = document.getElementById("pellicule");
const scenes = [
  [open, buildOpening(document.getElementById("stage-open"), open)],
  [film, buildFilm(document.getElementById("stage-film"), film)],
];

let queued = false;
function frame() {
  queued = false;
  pointer.x = lerp(pointer.x, pointer.tx, 0.1);
  pointer.y = lerp(pointer.y, pointer.ty, 0.1);
  for (const [section, render] of scenes) {
    // Une scène hors écran ne dessine rien.
    const r = section.getBoundingClientRect();
    if (r.bottom < -innerHeight * 0.2 || r.top > innerHeight * 1.2) {
      // Le petit nom de l'en-tête n'est masqué que pendant l'ouverture.
      if (section === open) brandMark.style.opacity = "1";
      continue;
    }
    render(progress(section));
  }
  if (Math.abs(pointer.x - pointer.tx) > 0.001 || Math.abs(pointer.y - pointer.ty) > 0.001) kick();
}
function kick() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(frame);
  }
}
addEventListener("scroll", kick, { passive: true });
const startW = innerWidth;
addEventListener("resize", () => {
  // Recomposer seulement quand la largeur change vraiment (pas la barre d'adresse mobile).
  if (Math.abs(innerWidth - startW) > 40) location.reload();
  else kick();
});
kick();

/* ─────────── Accueil normal : rangées et chaînes ─────────── */

const home = document.getElementById("accueil");
for (const row of ROWS) {
  home.append(
    el(`<section class="row" aria-labelledby="row-${esc(row.title)}">
      <div class="row-head">
        <h2 class="row-title" id="row-${esc(row.title)}">${esc(row.title)}</h2>
        <a class="row-more" href="${row.href}">Tout voir</a>
      </div>
      <ul class="rail">${row.items
        .map(
          (f) => `<li><a class="card" href="${f.href}">
            <span class="card-poster"><img src="${f.poster}" alt="" loading="lazy" decoding="async" /></span>
            <strong>${esc(f.title)}</strong><span>${f.year ?? ""}</span>
          </a></li>`,
        )
        .join("")}</ul>
    </section>`),
  );
}
home.append(
  el(`<section class="row" aria-labelledby="row-tv">
    <div class="row-head">
      <h2 class="row-title" id="row-tv">TV en direct</h2>
      <a class="row-more" href="${APP}/tv">Toutes les chaînes</a>
    </div>
    <ul class="rail">${CHANNELS.map(
      (c) => `<li><a class="channel" href="${c.href}">
          <span class="channel-logo-box"><img class="channel-logo" src="${c.logo}" alt="" loading="lazy" referrerpolicy="no-referrer" /></span>
          <span class="channel-name">${esc(c.name.replace(/\s*\((?:\d+p)\)/, ""))}</span>
        </a></li>`,
    ).join("")}</ul>
  </section>`),
);

/* Liste complète (mouvement réduit) */
document.getElementById("all").append(
  ...FILMS.map((f) =>
    el(`<li><a href="${f.href}"><img src="${f.poster}" alt="" loading="lazy" /><strong>${esc(f.title)}</strong><span>${f.year}</span></a></li>`),
  ),
);

// Accès direct pour les captures : ?p=0.5 (ouverture) ou ?f=0.5 (pellicule).
const target = params.has("f") ? [film, Number(params.get("f"))] : params.has("p") ? [open, Number(params.get("p"))] : null;
if (target && !Number.isNaN(target[1])) {
  requestAnimationFrame(() => {
    scrollTo(0, scrollFor(target[0], target[1]));
    kick();
  });
}

// Le grand nom de l'ouverture tient dans 88 % de la largeur, quelle que soit la police.
document.fonts.ready.then(() => {
  const word = document.querySelector(".c-word");
  if (!word) return;
  word.style.fontSize = "100px";
  const size = Math.min(300, (100 * innerWidth * 0.88) / word.scrollWidth);
  word.style.fontSize = `${size}px`;
  kick();
});
