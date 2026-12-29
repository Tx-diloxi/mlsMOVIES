import assert from "node:assert/strict";
import test from "node:test";
import { mapMdbList, parseLetterboxdHtml } from "./ratings";
import { formatRating, ratingTone, sortRatings } from "./tmdb-shared";

test("parseLetterboxdHtml lit la note, les votes, la page et l'identifiant IMDb", () => {
  const html = `<link rel="canonical" href="https://letterboxd.com/film/dune-part-two/">
    <meta name="twitter:data2" content="4.39 out of 5">
    <script type="application/ld+json">{"aggregateRating":{"ratingValue":4.39,"ratingCount":4393645}}</script>
    <a href="http://www.imdb.com/title/tt15239678/maindetails">IMDb</a>`;
  assert.deepEqual(parseLetterboxdHtml(html), {
    value: 4.39,
    votes: 4393645,
    url: "https://letterboxd.com/film/dune-part-two/",
    imdbId: "tt15239678",
  });
  assert.equal(parseLetterboxdHtml("<html>Just a moment...</html>").value, undefined);
});

test("mapMdbList garde les sources connues avec une note, dans l'ordre d'affichage", () => {
  const out = mapMdbList({
    ratings: [
      { source: "tmdb", value: 76 },
      { source: "metacritic", value: null },
      { source: "imdb", value: 7.6, votes: 1200 },
      { source: "rogerebert", value: 3.5 },
      { source: "tomatoes", value: 92 },
    ],
  });
  assert.deepEqual(
    out.map((r) => r.source),
    ["imdb", "tomatoes", "tmdb"],
  );
});

test("formatRating et ratingTone suivent le barème de chaque source", () => {
  assert.equal(formatRating({ source: "imdb", value: 7.6 }), "7,6/10");
  assert.equal(formatRating({ source: "letterboxd", value: 4.39 }), "4,4/5");
  assert.equal(formatRating({ source: "tomatoes", value: 91.6 }), "92 %");
  assert.equal(ratingTone({ source: "letterboxd", value: 4.39 }), "good");
  assert.equal(ratingTone({ source: "imdb", value: 6.1 }), "mixed");
  assert.equal(ratingTone({ source: "tmdb", value: 40 }), "low");
  assert.equal(sortRatings([{ source: "imdb", value: 7 }, { source: "imdb", value: 8 }]).length, 1);
});
