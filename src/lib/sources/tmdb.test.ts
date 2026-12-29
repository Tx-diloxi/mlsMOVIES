import assert from "node:assert/strict";
import test from "node:test";
import {
  bestTrailer,
  mergeTmdbMeta,
  normalizeTmdbImage,
  parseRuntimeMinutes,
  parseTmdbHtml,
  parseTmdbMarkdown,
  parseTmdbPersonMarkdown,
  parseTmdbSearchMarkdown,
  pickTmdbMatch,
  rankVideos,
  type TmdbVideo,
} from "./tmdb";
import { inferTmdbId } from "./aggregate";
import { looksLikeChallenge } from "./jina";

const MOVIE_MD = `
## [Dune : Deuxième partie](https://www.themoviedb.org/movie/693134-dune-part-two?language=fr-FR)(2024)

 PG-13  01/03/2024 (US) [Science-Fiction](https://www.themoviedb.org/genre/878-science-fiction/movie?language=fr-FR) et [Aventure](https://www.themoviedb.org/genre/12-adventure/movie?language=fr-FR) 2h 45m 

*   [Bande-annonce](https://www.themoviedb.org/video/play?language=fr-FR&key=oGimpDBwkFc)14 Bandes-annonces [Bande-annonce officielle 3 \\[VF\\]12 décembre 2023](https://www.themoviedb.org/video/play?language=fr-FR&key=oGimpDBwkFc)[Bande-annonce officielle 2 \\[VOST\\]29 juin 2023](https://www.themoviedb.org/video/play?language=fr-FR&key=Iz865hwcZ-E)[Bande-annonce officielle 2 \\[VF\\]29 juin 2023](https://www.themoviedb.org/video/play?language=fr-FR&key=e-_NMJ1JIbk)  Amorces [Teaser \\[VO\\]](https://www.themoviedb.org/video/play?language=fr-FR&key=oOKHVtgPJ00)

### Longue vie à la Rébellion !

### Synopsis

Le voyage mythique de Paul Atreides qui s'allie à Chani et aux Fremen.

1.   [Denis Villeneuve](https://www.themoviedb.org/person/137427-denis-villeneuve?language=fr-FR)

Director, Screenplay

2.   [Jon Spaihts](https://www.themoviedb.org/person/564940-jon-spaihts?language=fr-FR)

Screenplay

### Têtes d'affiche

1.   [![Image 19: Timothée Chalamet](https://media.themoviedb.org/t/p/w138_and_h175_face/dFxpwRpmzpVfP1zjluH68DeQhyj.jpg)](https://www.themoviedb.org/person/1190668-timothee-chalamet?language=fr-FR)
[Timothée Chalamet](https://www.themoviedb.org/person/1190668-timothee-chalamet?language=fr-FR)

Paul Atreides

2.   [![Image 20: Zendaya](https://media.themoviedb.org/t/p/w138_and_h175_face/cc5gOrkI2vO1sAWynTjCJ1S9qIn.jpg)](https://www.themoviedb.org/person/505107-zendaya?language=fr-FR)
[Zendaya](https://www.themoviedb.org/person/505107-zendaya?language=fr-FR)

Chani

![Image 14: Dune : Deuxième partie](https://media.themoviedb.org/t/p/w300_and_h450_face/iRNbRAIGQQr5diGnjpwJFm0dgt4.jpg)

![Image 29: Dune : Deuxième partie](https://media.themoviedb.org/t/p/w533_and_h300_face/24Ov8wnusgnzXwjV1eDm0Lzo5da.jpg)
`;

const HTML_PAGE = `<!doctype html><html><head>
<meta property="og:image" content="https://image.tmdb.org/t/p/w500/t1i10ptOivG4hV7erkX3tmKpiqm.jpg">
<meta property="og:image" content="https://image.tmdb.org/t/p/w1280_and_h800_multi_faces/abcDEFbackdrop.jpg">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Movie","name":"Fight Club","description":"Le narrateur vit seul.","duration":"PT2H19M","datePublished":"1999-10-15","genre":["Drame","Thriller"],"aggregateRating":{"ratingValue":8.438,"ratingCount":33726},"image":"https://image.tmdb.org/t/p/w500/t1i10ptOivG4hV7erkX3tmKpiqm.jpg","countryOfOrigin":[{"name":"États-Unis"}],"director":[{"name":"David Fincher"}]}</script>
</head><body>
<h3 class="tagline">La première règle du Fight Club est : on ne parle pas du Fight Club.</h3>
<span class="runtime"> 2h 19m </span><span class="certification">R</span>
<a class="no_click play_trailer" href="/video/play?language=fr-FR&amp;key=tZpXdiB_pg0" data-site="YouTube" data-id="tZpXdiB_pg0" data-title="Bande-annonce"></a>
<a class="no_click play_trailer" href="/video/play?key=abcDEF12345" data-site="YouTube" data-id="abcDEF12345" data-title="Fight Club – Bande Annonce VOST"></a>
</body></html>`;

const SEARCH_MD = `
[![Image 3: Dune : Deuxième partie](https://media.themoviedb.org/t/p/w94_and_h141_face/iRNbRAIGQQr5diGnjpwJFm0dgt4.jpg)](https://www.themoviedb.org/movie/693134-dune-part-two?language=fr-FR)

## [Dune : Deuxième partie (Dune: Part Two)](https://www.themoviedb.org/movie/693134-dune-part-two?language=fr-FR) 1 mars 2024

Le voyage mythique de Paul Atreides.

[![Image 4: Dune](https://media.themoviedb.org/t/p/w94_and_h141_face/oldDune.jpg)](https://www.themoviedb.org/movie/438631-dune?language=fr-FR)

## [Dune (Dune)](https://www.themoviedb.org/movie/438631-dune?language=fr-FR) 15 septembre 2021

Un autre désert.
`;

test("normalizeTmdbImage normalise les hôtes et les tailles", () => {
  assert.equal(
    normalizeTmdbImage("https://media.themoviedb.org/t/p/w300_and_h450_face/abc.jpg", "w500"),
    "https://image.tmdb.org/t/p/w500/abc.jpg",
  );
  assert.equal(
    normalizeTmdbImage("https://image.tmdb.org/t/p/original/logo.png", "w780"),
    "https://image.tmdb.org/t/p/w780/logo.png",
  );
  assert.equal(normalizeTmdbImage("https://evil.example/t/p/w500/abc.jpg", "w500"), undefined);
  assert.equal(normalizeTmdbImage("/abc.jpg", "w500"), "https://image.tmdb.org/t/p/w500/abc.jpg");
  assert.equal(normalizeTmdbImage(null, "w500"), undefined);
});

test("parseRuntimeMinutes lit les formats TMDB", () => {
  assert.equal(parseRuntimeMinutes("2h 45m"), 165);
  assert.equal(parseRuntimeMinutes("1h"), 60);
  assert.equal(parseRuntimeMinutes("47m"), 47);
  assert.equal(parseRuntimeMinutes("inconnu"), undefined);
});

test("parseTmdbMarkdown extrait les métadonnées d'un film", () => {
  const meta = parseTmdbMarkdown(MOVIE_MD, "movie", 693134);
  assert.equal(meta.title, "Dune : Deuxième partie");
  assert.equal(meta.year, 2024);
  assert.equal(meta.certification, "PG-13");
  assert.equal(meta.runtime, 165);
  assert.deepEqual(meta.genres, ["Science-Fiction", "Aventure"]);
  assert.equal(meta.tagline, "Longue vie à la Rébellion !");
  assert.equal(
    meta.overview,
    "Le voyage mythique de Paul Atreides qui s'allie à Chani et aux Fremen.",
  );
  assert.equal(meta.poster, "https://image.tmdb.org/t/p/w500/iRNbRAIGQQr5diGnjpwJFm0dgt4.jpg");
  assert.equal(meta.backdrop, "https://image.tmdb.org/t/p/w1280/24Ov8wnusgnzXwjV1eDm0Lzo5da.jpg");
  assert.deepEqual(meta.cast[0], {
    id: 1190668,
    name: "Timothée Chalamet",
    character: "Paul Atreides",
    profile: "https://image.tmdb.org/t/p/w185/dFxpwRpmzpVfP1zjluH68DeQhyj.jpg",
  });
  assert.equal(meta.cast[1]?.name, "Zendaya");
  assert.equal(meta.cast[1]?.character, "Chani");
  assert.deepEqual(meta.crew[0], { name: "Denis Villeneuve", job: "Director, Screenplay" });
  assert.ok(meta.videos.some((v) => v.key === "e-_NMJ1JIbk" && v.lang === "VF"));
  assert.ok(meta.videos.some((v) => v.key === "Iz865hwcZ-E" && v.lang === "VOST"));
  assert.equal(bestTrailer(meta.videos)?.lang, "VF");
  assert.equal(bestTrailer(meta.videos)?.key, "oGimpDBwkFc");
});

test("parseTmdbMarkdown rejette une page de challenge Cloudflare", () => {
  const meta = parseTmdbMarkdown("<html><title>Just a moment...</title></html>", "movie", 1);
  assert.equal(meta.title, undefined);
  assert.equal(meta.videos.length, 0);
  assert.equal(looksLikeChallenge("<title>Just a moment...</title>"), true);
});

test("parseTmdbHtml extrait JSON-LD, tagline, vidéos et images", () => {
  const meta = parseTmdbHtml(HTML_PAGE, "movie", 550);
  assert.equal(meta.title, "Fight Club");
  assert.equal(meta.year, 1999);
  assert.equal(meta.runtime, 139);
  assert.equal(meta.rating, 8.438);
  assert.equal(meta.voteCount, 33726);
  assert.deepEqual(meta.genres, ["Drame", "Thriller"]);
  assert.equal(
    meta.tagline,
    "La première règle du Fight Club est : on ne parle pas du Fight Club.",
  );
  assert.equal(meta.certification, "R");
  assert.equal(meta.poster, "https://image.tmdb.org/t/p/w500/t1i10ptOivG4hV7erkX3tmKpiqm.jpg");
  assert.equal(meta.backdrop, "https://image.tmdb.org/t/p/w1280/abcDEFbackdrop.jpg");
  assert.deepEqual(meta.crew[0], { name: "David Fincher", job: "Réalisation" });
  assert.equal(meta.videos.length, 2);
  assert.equal(meta.videos[0]?.lang, "VOST");
  assert.equal(meta.videos[0]?.key, "abcDEF12345");
});

test("parseTmdbHtml renvoie une fiche vide sur un challenge", () => {
  const meta = parseTmdbHtml("<title>Attention Required! | Cloudflare</title>", "movie", 1);
  assert.equal(meta.title, undefined);
  assert.equal(meta.rating, undefined);
});

test("rankVideos classe VF > VOST > AUTRE > VO et Trailer avant Teaser", () => {
  const video = (over: Partial<TmdbVideo>): TmdbVideo => ({
    key: "abcdefghijk",
    title: "Bande-annonce",
    lang: "AUTRE",
    type: "Trailer",
    site: "YouTube",
    ...over,
  });
  const ranked = rankVideos([
    video({ key: "vo_teaser000", lang: "VO", type: "Teaser", title: "Teaser [VO]" }),
    video({ key: "vo_trailer00", lang: "VO", type: "Trailer", title: "Trailer [VO]" }),
    video({ key: "vost_trailer", lang: "VOST", type: "Trailer", title: "Trailer [VOST]" }),
    video({ key: "vf_trailer0", lang: "VF", type: "Trailer", title: "Trailer [VF]" }),
    video({ key: "vf_clip00000", lang: "VF", type: "Clip", title: "Extrait [VF]" }),
  ]);
  assert.deepEqual(
    ranked.map((v) => v.key),
    ["vf_trailer0", "vost_trailer", "vo_trailer00", "vf_clip00000", "vo_teaser000"],
  );
  assert.equal(bestTrailer(ranked)?.key, "vf_trailer0");
});

test("bestTrailer retombe sur la meilleure vidéo si aucun trailer", () => {
  const teaser: TmdbVideo = {
    key: "abcdefghijk",
    title: "Teaser [VF]",
    lang: "VF",
    type: "Teaser",
    site: "YouTube",
  };
  assert.equal(bestTrailer([teaser])?.key, "abcdefghijk");
  assert.equal(bestTrailer([]), undefined);
});

test("mergeTmdbMeta complète les champs manquants sans écraser l'existant", () => {
  const base = parseTmdbMarkdown(MOVIE_MD, "movie", 693134);
  const merged = mergeTmdbMeta(base, {
    rating: 8.2,
    voteCount: 1200,
    title: "Autre titre",
    videos: [
      { key: "zzzzzzzzzzz", title: "Autre [VF]", lang: "VF", type: "Trailer", site: "YouTube" },
    ],
  });
  assert.equal(merged.title, "Dune : Deuxième partie");
  assert.equal(merged.rating, 8.2);
  assert.equal(merged.voteCount, 1200);
  assert.ok(merged.videos.some((v) => v.key === "zzzzzzzzzzz"));
  assert.ok(merged.videos.some((v) => v.key === "oGimpDBwkFc"));
});

test("parseTmdbSearchMarkdown lit les résultats et pickTmdbMatch choisit le bon", () => {
  const results = parseTmdbSearchMarkdown(SEARCH_MD, "movie");
  assert.equal(results.length, 2);
  assert.deepEqual(
    {
      id: results[0]?.id,
      title: results[0]?.title,
      original: results[0]?.originalTitle,
      year: results[0]?.year,
    },
    { id: 693134, title: "Dune : Deuxième partie", original: "Dune: Part Two", year: 2024 },
  );
  assert.equal(
    results[0]?.poster,
    "https://image.tmdb.org/t/p/w342/iRNbRAIGQQr5diGnjpwJFm0dgt4.jpg",
  );
  assert.equal(results[1]?.id, 438631);
  assert.equal(pickTmdbMatch(results, "Dune Deuxieme partie", 2024)?.id, 693134);
  assert.equal(pickTmdbMatch(results, "Dune", 2021)?.id, 438631);
  assert.equal(pickTmdbMatch(results, "Film inexistant", 2024), null);
  assert.equal(pickTmdbMatch([], "Dune", 2024), null);
});

test("inferTmdbId déduit l'identifiant TMDB des identifiants de sources", () => {
  assert.equal(inferTmdbId("m-123"), 123);
  assert.equal(inferTmdbId("s-456"), 456);
  assert.equal(inferTmdbId("movie/789"), 789);
  assert.equal(inferTmdbId("tv/12"), 12);
  assert.equal(inferTmdbId("movie/abc"), undefined);
  assert.equal(inferTmdbId("anime-sama:one-piece"), undefined);
});

test("parseTmdbPersonMarkdown lit la bio, les infos et distingue films, séries et voix", () => {
  const md = [
    "Title: Jean Dupont",
    "",
    "![Image 1: Jean Dupont](https://media.themoviedb.org/t/p/w300_and_h450_face/abc.jpg)",
    "**Célèbre pour** Interprétation",
    "**Date de naissance** 11 novembre 1974 (52 ans)",
    "**Lieu de naissance** Paris, France",
    "### Biographie",
    "Acteur français.",
    "Acteur français.",
    "—[Projet futur](https://www.themoviedb.org/movie/9-futur?language=fr-FR) incarnant X",
    "2024[Le Film](https://www.themoviedb.org/movie/10-le-film?language=fr-FR) incarnant Paul 2023[La Série](https://www.themoviedb.org/tv/20-la-serie?language=fr-FR)[3 épisodes](https://www.themoviedb.org/tv/20-la-serie/episodes?language=fr-FR) incarnant Luc 2022[Le Dessin animé](https://www.themoviedb.org/movie/30-dessin?language=fr-FR) incarnant Rex (voice) 2021[Talk](https://www.themoviedb.org/tv/40-talk?language=fr-FR) incarnant Self",
    "2020[Autre](https://www.themoviedb.org/movie/50-autre?language=fr-FR) incarnant Marc",
    "### Production",
    "2019[Prod](https://www.themoviedb.org/movie/60-prod?language=fr-FR) … Producteur",
  ].join("\n");
  const p = parseTmdbPersonMarkdown(md, 7);
  assert.equal(p.name, "Jean Dupont");
  assert.equal(p.birthplace, "Paris, France");
  assert.equal(p.bio, "Acteur français.");
  assert.match(p.photo ?? "", /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/abc\.jpg$/);
  // 4 rôles réels : le « Self » est écarté, le projet sans date et la production aussi.
  assert.deepEqual(
    p.credits.map((c) => c.id),
    [10, 20, 30, 50],
  );
  assert.equal(p.credits.find((c) => c.id === 30)?.voice, true);
  assert.equal(p.credits.find((c) => c.id === 20)?.media, "tv");
  assert.equal(p.credits.find((c) => c.id === 20)?.episodes, 3);
});

test("normalizeTmdbImage accepte le chemin court de l'API officielle", () => {
  assert.equal(normalizeTmdbImage("/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg", "w185"), "https://image.tmdb.org/t/p/w185/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg");
  assert.equal(normalizeTmdbImage("/logo.svg", "w500"), "https://image.tmdb.org/t/p/w500/logo.svg");
  assert.equal(normalizeTmdbImage("/../etc/passwd", "w500"), undefined);
});
