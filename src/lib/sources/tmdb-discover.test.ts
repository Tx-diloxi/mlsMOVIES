import assert from "node:assert/strict";
import test from "node:test";
import { parsePersonSearchHtml, parseTrendingMarkdown, pickCatalogMatch } from "./tmdb-discover";
import { parseTmdbRef } from "./tmdb-shared";

test("parseTrendingMarkdown lit les tendances (films et séries, affiche, année)", () => {
  const md = [
    "[![Image 1: Hunger Games](https://media.themoviedb.org/t/p/w220_and_h330_face/3jDPLGpt7rHqiObTWCejedi9bgw.jpg)](https://www.themoviedb.org/movie/1300968-the-hunger-games?language=fr-FR)",
    "",
    "## [Hunger Games : Lever de soleil sur la moisson](https://www.themoviedb.org/movie/1300968-the-hunger-games?language=fr-FR)",
    "",
    "20 novembre 2026",
    "",
    "[![Image 2: Harry Potter](https://media.themoviedb.org/t/p/w220_and_h330_face/Aahio8n39glkstegtRvMA3qqk2a.jpg)](https://www.themoviedb.org/tv/224377-harry-potter?language=fr-FR)",
    "",
    "## [Harry Potter](https://www.themoviedb.org/tv/224377-harry-potter?language=fr-FR)",
    "",
    "25 décembre 2026",
  ].join("\n");
  const list = parseTrendingMarkdown(md);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    id: 1300968,
    media: "movie",
    title: "Hunger Games : Lever de soleil sur la moisson",
    year: 2026,
    poster: "https://image.tmdb.org/t/p/w342/3jDPLGpt7rHqiObTWCejedi9bgw.jpg",
  });
  assert.equal(list[1].media, "tv");
});

test("parsePersonSearchHtml lit les artistes trouvés", () => {
  const html = `<div id="person_results" class="search_results person"><div class="results flex">
  <div class="item profile list_item"><div class="flex"><div class="image_content">
  <a id="person_6193" class="result" href="/person/6193-leonardo-dicaprio?language=fr-FR" title="Leonardo DiCaprio" alt="Leonardo DiCaprio">
  <img class="profile" src="https://media.themoviedb.org/t/p/w90_and_h90_face/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg" alt="Leonardo DiCaprio"></a></div>
  <div class="content"><p class="name"><a href="/person/6193-leonardo-dicaprio?language=fr-FR" title="Leonardo DiCaprio">Leonardo DiCaprio</a></p>
  <p class="sub"><span>Interprétation</span> • <a href="/movie/27205-inception?language=fr-FR" alt="Inception" title="Inception">Inception</a>, <a href="/movie/597-titanic?language=fr-FR" title="Titanic">Titanic</a></p></div></div></div>`;
  const [p] = parsePersonSearchHtml(html);
  assert.equal(p.id, 6193);
  assert.equal(p.name, "Leonardo DiCaprio");
  assert.equal(p.department, "Interprétation");
  assert.equal(p.photo, "https://image.tmdb.org/t/p/w185/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg");
  assert.deepEqual(p.knownFor.map((k) => k.title), ["Inception", "Titanic"]);
});

test("parseTmdbRef et pickCatalogMatch retrouvent la bonne fiche", () => {
  assert.deepEqual(parseTmdbRef("tmdb:movie-27205"), { media: "movie", id: 27205 });
  assert.equal(parseTmdbRef("mewdew:m-1"), null);
  const candidates = [
    { id: "a:1", title: "Inception", year: 2010, kind: "series" },
    { id: "b:2", title: "Inception", year: 2010, kind: "movie" },
    { id: "c:3", title: "Inception Remake", year: 2026, kind: "movie" },
  ];
  assert.equal(pickCatalogMatch(candidates, { id: 27205, media: "movie", titles: ["Inception"], year: 2010 }), "b:2");
  assert.equal(
    pickCatalogMatch([{ id: "d:4", title: "Autre", kind: "movie", tmdbId: 27205 }], { id: 27205, media: "movie", titles: ["Inception"] }),
    "d:4",
  );
  assert.equal(pickCatalogMatch(candidates, { id: 1, media: "movie", titles: ["Titanic"], year: 1997 }), null);
});
