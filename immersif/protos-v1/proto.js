import { FEATURE, SECOND, WEEK } from "./data.js";

/* Mouvement séparé de l'habillage : ce fichier ne pose que transform et opacity. */

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
const params = new URLSearchParams(location.search);
const STORE = "mls-proto";
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(STORE) || "{}");
} catch {
  saved = {};
}
const gesture = ["x", "a", "b", "c"].includes(params.get("d")) ? params.get("d") : saved.d || "x";
const skin = ["sobre", "audace"].includes(params.get("s")) ? params.get("s") : saved.s || "sobre";
try {
  localStorage.setItem(STORE, JSON.stringify({ d: gesture, s: skin }));
} catch {
  /* stockage indisponible : on garde les valeurs de l'adresse */
}
document.documentElement.dataset.s = skin;
document.documentElement.dataset.d = gesture;

for (const a of document.querySelectorAll(".switch a")) {
  const d = a.dataset.d ?? gesture;
  const s = a.dataset.s ?? skin;
  a.href = `?d=${d}&s=${s}`;
  const on = a.dataset.d ? a.dataset.d === gesture : a.dataset.s === skin;
  if (on) a.setAttribute("aria-current", "true");
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const scene = document.getElementById("ouverture");
const scene2 = document.getElementById("semaine");

/* ─────────── Outils ─────────── */

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const map = (v, a, b) => clamp((v - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const el = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isMobile = () => innerWidth <= 640;

const PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>`;
const FILM = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>`;

function endBlock() {
  return el(`
    <div class="layer end" id="ce-soir">
      <p class="eyebrow">Ce soir à l'affiche</p>
      <h1 style="margin:10px 0 0"><img class="end-logo" src="${FEATURE.logo}" alt="${esc(FEATURE.title)}" /></h1>
      <ul class="end-meta">
        <li>★ ${FEATURE.rating}</li>${FEATURE.meta.map((m) => `<li>${m}</li>`).join("")}
      </ul>
      <p class="end-tag">${esc(FEATURE.tagline)}</p>
      <div class="actions">
        <a class="btn btn-primary" href="${FEATURE.href}">${PLAY}Regarder</a>
        <button type="button" class="btn btn-quiet" data-trailer>${FILM}Bande-annonce VF</button>
      </div>
    </div>`);
}

function secondBlock() {
  return el(`
    <div class="layer end">
      <p class="eyebrow">Aussi cette semaine</p>
      <h2 style="margin:10px 0 0"><img class="end-logo" src="${SECOND.logo}" alt="${esc(SECOND.title)}" /></h2>
      <ul class="end-meta">${SECOND.meta.map((m) => `<li>${m}</li>`).join("")}</ul>
      <p class="end-tag">${esc(SECOND.tagline)}</p>
      <div class="actions">
        <a class="btn btn-primary" href="${SECOND.href}">Voir la fiche</a>
        <a class="btn btn-quiet" href="http://localhost:8084/search?q=">Tout le catalogue</a>
      </div>
    </div>`);
}

/* Pointeur lissé : décale les plans, plus le proche que le loin. */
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

function progress(section) {
  if (reduced) return 1;
  const top = section.offsetTop;
  const span = section.offsetHeight - innerHeight;
  return clamp((scrollY - top) / span);
}

/* ─────────── A. Entrer dans la salle ─────────── */

function buildA(stage) {
  const seatsPerRow = isMobile() ? 6 : 17;
  const rows = [0, 1, 2]
    .map(
      (r) =>
        `<div class="layer a-seats" data-row="${r}">${Array.from({ length: seatsPerRow + r }, () => `<span class="a-seat"></span>`).join("")}</div>`,
    )
    .join("");
  stage.append(
    el(`<div class="layer a-wall"></div>`),
    el(`<div class="layer a-screen"><img class="cover" src="${FEATURE.backdrop}" alt="" /></div>`),
    el(`<div class="layer read-veil"></div>`),
    el(`<div class="layer a-curtain left"></div>`),
    el(`<div class="layer a-curtain right"></div>`),
    el(`<div class="layer a-valance"></div>`),
    el(`<p class="layer giant a-giant" aria-hidden="true">Ce soir</p>`),
    el(`<div class="layer a-intro">
          <p class="eyebrow">Ce soir à l'affiche</p>
          <img class="logo" src="${FEATURE.logo}" alt="" />
          <p class="hint">Faites défiler pour entrer dans la salle</p>
        </div>`),
  );
  for (const html of rows.split("</div>").filter(Boolean)) stage.append(el(html + "</div>"));
  stage.append(endBlock());

  const $ = (s) => stage.querySelector(s);
  const wall = $(".a-wall");
  const screen = $(".a-screen");
  const veil = $(".read-veil");
  const left = $(".a-curtain.left");
  const right = $(".a-curtain.right");
  const valance = $(".a-valance");
  const giant = $(".a-giant");
  const intro = $(".a-intro");
  const seats = [...stage.querySelectorAll(".a-seats")];
  const end = $(".end");

  let W0 = 0;
  let H0 = 0;
  const layout = () => {
    W0 = isMobile() ? innerWidth * 0.84 : Math.min(innerWidth * 0.6, 1100);
    H0 = W0 / 2.39;
    screen.style.width = `${W0}px`;
    screen.style.height = `${H0}px`;
    screen.style.marginLeft = `${-W0 / 2}px`;
    screen.style.marginTop = `${-H0 / 2}px`;
    seats.forEach((row, i) => {
      // Le rang le plus proche est le plus bas et le plus grand.
      row.style.bottom = isMobile() ? `${[-4, 3, 9][i]}vh` : `${[-9, 3, 12][i]}vh`;
    });
  };
  layout();

  return (p) => {
    const open = easeInOut(map(p, 0.04, 0.42));
    const grow = easeInOut(map(p, 0.3, 0.8));
    const sEnd = Math.max(innerWidth / W0, innerHeight / H0) * 1.02;
    const mx = pointer.x;
    const my = pointer.y;

    wall.style.opacity = String(1 - 0.7 * map(p, 0.12, 0.5) - 0.3 * map(p, 0.6, 0.8));
    left.style.transform = `translate3d(${-open * 100 + mx * 0.6}%, 0, 0)`;
    right.style.transform = `translate3d(${open * 100 + mx * 0.6}%, 0, 0)`;
    valance.style.transform = `translate3d(0, ${-open * 100}%, 0)`;
    giant.style.transform = `translate3d(calc(-50% + ${mx * -14}px), ${open * 30}vh, 0)`;
    giant.style.opacity = String(1 - map(p, 0.08, 0.3));
    intro.style.transform = `translate3d(calc(-50% + ${mx * -8}px), calc(-50% + ${-map(p, 0, 0.3) * 8}vh), 0)`;
    intro.style.opacity = String(1 - map(p, 0.06, 0.24));

    const s = lerp(1, sEnd, grow);
    const lift = lerp(-4, 0, grow);
    // Centre de l'écran ramené au centre exact quand il couvre tout.
    const dy = lerp(-0.04 * innerHeight, 0.04 * innerHeight, grow);
    screen.style.transform = `translate3d(${mx * 6 * (1 - grow)}px, ${dy + lift}px, 0) scale(${s})`;

    seats.forEach((row, i) => {
      const near = 2 - i; // 2 = premier rang, le plus proche
      // Les rangs descendent quand l'écran grandit, le premier plus vite : on avance vers l'écran.
      const out = easeInOut(map(p, 0.42, 0.82));
      row.style.transform = `translate3d(${mx * (8 + near * 14)}px, ${out * (24 + near * 22)}vh, 0) scale(${1 + near * 0.16})`;
      row.style.opacity = String(1 - map(p, 0.7, 0.86));
    });

    const show = map(p, 0.78, 0.93);
    veil.style.opacity = String(show);
    end.style.opacity = String(show);
    end.style.transform = `translate3d(0, ${(1 - ease(show)) * 24}px, 0)`;
    end.style.visibility = show > 0.02 ? "visible" : "hidden";
  };
}

/* ─────────── B. Dérouler la pellicule ─────────── */

function buildB(stage) {
  const frames = [...WEEK.slice(0, 9), { title: FEATURE.title, poster: FEATURE.poster, year: 2026 }];
  const back = [...WEEK].reverse();
  stage.append(
    el(`<div class="layer b-back">${[...back, ...back]
      .map((f) => `<img src="${f.poster}" alt="" loading="lazy" />`)
      .join("")}</div>`),
    el(`<p class="layer giant b-title" aria-hidden="true"></p>`),
    el(`<div class="layer b-strip">${frames
      .map((f) => `<div class="b-frame"><img src="${f.poster}" alt="" /></div>`)
      .join("")}</div>`),
    el(`<p class="layer b-caption" aria-live="polite"><strong></strong><span></span></p>`),
    el(`<div class="layer b-intro">
          <p class="eyebrow">Ce soir à l'affiche</p>
          <img class="logo" src="${FEATURE.logo}" alt="" />
          <p class="hint">Déroulez la semaine jusqu'à la séance de ce soir</p>
        </div>`),
    el(`<div class="layer b-develop"><img class="cover" src="${FEATURE.backdrop}" alt="" /></div>`),
    el(`<div class="layer read-veil"></div>`),
  );
  stage.append(endBlock());

  const $ = (s) => stage.querySelector(s);
  const backRow = $(".b-back");
  const title = $(".b-title");
  const strip = $(".b-strip");
  const items = [...stage.querySelectorAll(".b-frame")];
  const capT = $(".b-caption strong");
  const capY = $(".b-caption span");
  const caption = $(".b-caption");
  const develop = $(".b-develop");
  const introB = $(".b-intro");
  const veil = $(".read-veil");
  const end = $(".end");

  let FW = 0;
  let GAP = 0;
  let PAD = 0;
  const layout = () => {
    FW = isMobile() ? innerWidth * 0.42 : Math.min(Math.max(innerWidth * 0.15, 170), 260);
    GAP = isMobile() ? 14 : 22;
    PAD = innerWidth * 0.4;
    strip.style.setProperty("--frame-w", `${FW}px`);
    strip.style.setProperty("--frame-gap", `${GAP}px`);
    strip.style.setProperty("--strip-h", `${FW * 1.5 + 64}px`);
    strip.style.marginTop = `${-(FW * 1.5 + 64) / 2}px`;
    strip.style.width = `${PAD * 2 + frames.length * (FW + GAP)}px`;
  };
  layout();

  let shown = -1;
  return (p) => {
    const run = easeInOut(map(p, 0, 0.42));
    const c = run * (frames.length - 1);
    const x = innerWidth / 2 - (PAD + c * (FW + GAP) + FW / 2);
    strip.style.transform = `translate3d(${x + pointer.x * -10}px, ${pointer.y * -6}px, 0)`;

    items.forEach((node, i) => {
      const d = i - c;
      const a = Math.abs(d);
      const focus = Math.max(0, 1 - a);
      node.style.transform = `perspective(1100px) translateZ(${-a * 60}px) rotateY(${clamp(-d * 14, -40, 40)}deg) scale(${1 + focus * 0.3})`;
      node.style.opacity = String(1 - Math.min(a * 0.14, 0.62));
      node.style.zIndex = String(100 - Math.round(a * 10));
    });

    backRow.style.transform = `translate3d(${-innerWidth * 0.2 + run * innerWidth * 0.5 + pointer.x * 4}px, 0, 0)`;

    const idx = Math.round(c);
    if (idx !== shown) {
      shown = idx;
      const f = frames[idx];
      title.textContent = f.title.split(" : ")[0];
      capT.textContent = f.title;
      capY.textContent = String(f.year);
    }
    title.style.transform = `translate3d(${pointer.x * 16}px, 0, 0)`;

    const dev = easeInOut(map(p, 0.44, 0.58));
    strip.style.opacity = String(1 - dev);
    title.style.opacity = String(1 - dev);
    title.style.visibility = dev > 0.98 ? "hidden" : "visible";
    caption.style.opacity = String(map(p, 0.08, 0.14) * (1 - map(p, 0.38, 0.44)));
    develop.style.opacity = String(dev);
    develop.style.transform = `scale(${lerp(1.18, 1, dev)})`;
    backRow.style.opacity = String(0.14 * (1 - dev));
    introB.style.opacity = String(1 - map(p, 0.03, 0.12));

    const show = map(p, 0.56, 0.64);
    veil.style.opacity = String(show);
    end.style.opacity = String(show);
    end.style.transform = `translate3d(0, ${(1 - ease(show)) * 24}px, 0)`;
    end.style.visibility = show > 0.02 ? "visible" : "hidden";
  };
}

/* ─────────── C. Traverser les affiches ─────────── */

function buildC(stage, { week = false } = {}) {
  const P = 900;
  const items = [...WEEK, ...WEEK.slice(6), ...WEEK.slice(0, 6)];
  const view = el(`<div class="layer c-view"><div class="c-world"></div></div>`);
  const world = view.firstElementChild;
  stage.append(view);

  // Chaque affiche est un lien : survol, toucher et clavier ouvrent le film.
  const nodes = items.map((f, i) => {
    const n = el(`<div class="c-item"><a class="c-link" href="http://localhost:8084/search?q=${encodeURIComponent(f.title)}" ${i >= WEEK.length ? 'tabindex="-1" aria-hidden="true"' : ""}>
        <img class="c-poster" src="${f.poster}" alt="" loading="${i < 4 ? "eager" : "lazy"}" />
        <span class="c-name">${esc(f.title)}</span>
      </a></div>`);
    world.append(n);
    return n;
  });
  const giant = el(`<div class="c-item"><p class="giant c-giant" aria-hidden="true">${week ? "Cette semaine" : "Ce soir"}</p></div>`);
  world.append(giant);
  const target = week ? SECOND : FEATURE;
  const screen = el(`<div class="c-item c-screen"><img class="cover" src="${target.backdrop}" alt="" /></div>`);
  world.append(screen);

  stage.append(
    week
      ? el(`<div class="layer c-intro">
          <h2 class="c-heading">Cette semaine</h2>
          <p class="hint">${WEEK.length} films à l'affiche. Avancez, chaque affiche s'ouvre</p>
        </div>`)
      : el(`<div class="layer c-intro">
          <p class="eyebrow">Ce soir à l'affiche</p>
          <img class="logo" src="${FEATURE.logo}" alt="" />
          <p class="hint">Avancez entre les films de la semaine jusqu'à l'écran</p>
        </div>`),
    el(`<div class="layer read-veil"></div>`),
  );
  stage.append(week ? secondBlock() : endBlock());
  const intro = stage.querySelector(".c-intro");
  const veil = stage.querySelector(".read-veil");
  const end = stage.querySelector(".end");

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
    Z = m ? 300 : 380;
    side = m ? innerWidth * 0.34 : Math.min(innerWidth * 0.38, 620);
    PW = m ? 128 : Math.min(Math.max(innerWidth * 0.15, 180), 250);
    stage.style.setProperty("--poster-w", `${PW}px`);
    pos.length = 0;
    items.forEach((_, i) => {
      const dir = i % 2 ? 1 : -1;
      pos.push({
        x: dir * side - PW / 2,
        y: (Math.floor(i / 2) % 2 ? -1 : 1) * innerHeight * 0.17 + (((i * 37) % 5) - 2) * innerHeight * 0.02 - (PW * 1.5) / 2,
        z: -(i * Z) - Z * 0.3,
        r: -dir * 24,
      });
    });
    zScreen = -(items.length + 2) * Z;
    SW = innerWidth;
    SH = SW / 2.39;
    screen.style.width = `${SW}px`;
    screen.style.height = `${SH}px`;
    // Au bout du trajet, l'écran couvre tout le cadre.
    const k = Math.max(1, innerHeight / SH) * 1.03;
    camEnd = -zScreen + (P - P / k);
  };
  layout();

  const section = stage.parentElement;
  return (p) => {
    // Pendant que le panneau monte, le couloir reste calé sur l'écran : le bord le révèle.
    const rise = week ? Math.max(0, section.getBoundingClientRect().top) : 0;
    view.style.transform = rise ? `translate3d(0, ${-rise}px, 0)` : "";
    intro.style.translate = rise ? `0 ${-rise}px` : "";
    const move = easeInOut(map(p, 0, 0.84));
    const cam = move * camEnd;
    const mx = pointer.x;
    const my = pointer.y;
    world.style.transform = `translate3d(${mx * -24}px, ${my * -12}px, ${cam}px) rotateY(${mx * 2.5}deg)`;

    nodes.forEach((n, i) => {
      const q = pos[i];
      const rel = q.z + cam; // distance à la caméra, négative devant
      const fog = clamp(1 + rel / (Z * 10));
      const pass = 1 - map(rel, P * 0.25, P * 0.7);
      n.style.transform = `translate3d(${q.x}px, ${q.y}px, ${q.z}px) rotateY(${q.r}deg)`;
      n.style.opacity = String(Math.min(fog, pass));
      n.style.visibility = rel > P * 0.75 ? "hidden" : "visible";
    });

    const gz = -Z * 0.6;
    const grel = gz + cam;
    giant.style.transform = `translate3d(-50%, -50%, ${gz}px)`;
    giant.style.opacity = String(1 - map(grel, P * 0.1, P * 0.6));
    giant.style.visibility = grel > P * 0.7 ? "hidden" : "visible";

    screen.style.transform = `translate3d(${-SW / 2}px, ${-SH / 2}px, ${zScreen}px)`;
    screen.style.opacity = String(Math.max(0.4, clamp(1 + (zScreen + cam) / (Z * 9))));

    intro.style.opacity = String(1 - map(p, 0.02, 0.16));
    intro.style.transform = `translate3d(0, ${-map(p, 0, 0.2) * 4}vh, 0)`;

    const show = map(p, 0.86, 0.96);
    veil.style.opacity = String(show);
    end.style.opacity = String(show);
    end.style.transform = `translate3d(0, ${(1 - ease(show)) * 24}px, 0)`;
    end.style.visibility = show > 0.02 ? "visible" : "hidden";
  };
}

/* ─────────── Une seule boucle ─────────── */

const stage1 = document.getElementById("stage");
const stage2 = document.getElementById("stage2");
const scenes = [];
if (gesture === "x") {
  // Croisé : la pellicule jusqu'au film de ce soir, puis le couloir des films de la semaine.
  scenes.push([scene, buildB(stage1)], [scene2, buildC(stage2, { week: true })]);
} else {
  scenes.push([scene, { a: buildA, b: buildB, c: buildC }[gesture](stage1)]);
  scene2.hidden = true;
}
let queued = false;
function frame() {
  queued = false;
  pointer.x = lerp(pointer.x, pointer.tx, 0.12);
  pointer.y = lerp(pointer.y, pointer.ty, 0.12);
  for (const [section, render] of scenes) {
    // Une scène hors écran ne dessine rien.
    const r = section.getBoundingClientRect();
    if (r.bottom < -innerHeight * 0.2 || r.top > innerHeight * 1.2) continue;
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
// Recomposer seulement quand la largeur change vraiment (pas la barre d'adresse mobile).
const startW = innerWidth;
addEventListener("resize", () => {
  if (Math.abs(innerWidth - startW) > 40) location.reload();
  else kick();
});
kick();

/* ─────────── Cette semaine ─────────── */

document.getElementById("week").append(
  ...WEEK.map((f) =>
    el(`<li><a href="http://localhost:8084/search?q=${encodeURIComponent(f.title)}">
          <img src="${f.poster}" alt="" loading="lazy" />
          <strong>${esc(f.title)}</strong><span>${f.year}</span>
        </a></li>`),
  ),
);

/* ─────────── Bande-annonce (dialogue natif : Échap et focus gérés) ─────────── */

const dialog = document.getElementById("trailer");
const frameBox = document.getElementById("trailer-frame");
document.addEventListener("click", (e) => {
  if (!(e.target instanceof Element) || !e.target.closest("[data-trailer]")) return;
  frameBox.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${FEATURE.trailer}?autoplay=1&hl=fr&rel=0" title="Bande-annonce VF de ${esc(FEATURE.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  dialog.showModal();
});
document.getElementById("trailer-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  frameBox.innerHTML = "";
});

// Accès direct pour les captures : ?p=0.5 (ouverture) ou ?p2=0.5 (cette semaine).
const pin = params.has("p2") ? Number(params.get("p2")) : Number(params.get("p"));
const pinScene = params.has("p2") ? scene2 : scene;
if (!Number.isNaN(pin) && (params.has("p") || params.has("p2"))) {
  requestAnimationFrame(() => {
    scrollTo(0, pinScene.offsetTop + pin * (pinScene.offsetHeight - innerHeight));
    kick();
  });
}
document.querySelector(".week").hidden = gesture === "x";
