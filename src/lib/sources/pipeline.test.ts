import assert from "node:assert/strict";
import test from "node:test";
import { decodeRef, encodeRef } from "./aggregate";
import { extractFromHtml, unpack } from "./extract";
import { embedUrl, fluxora, parseCatalogue, shouldEmbed, toItem } from "./providers/fluxora";
import { parseLogos } from "./logos";
import { normTitle } from "./normalize";
import { makeEpisodeId, parseEpisodeId, seasonLabel } from "@/lib/anime/format";
import { categoryOf, parseM3u } from "./tv";

test("encodeRef / decodeRef préservent les slashs et les pourcents", () => {
  for (const ref of [
    { provider: "mewdew", externalId: "m-123" },
    { provider: "lilystream", externalId: "tv/438631" },
    { provider: "anime-sama", externalId: "one-piece/saison1/vf" },
    { provider: "cpasmieux", externalId: "100%film" },
  ]) {
    const encoded = encodeRef(ref);
    assert.ok(!/[/%]/.test(encoded), `identifiant non URL-safe : ${encoded}`);
    assert.deepEqual(decodeRef(encoded), ref);
  }
  assert.equal(decodeRef("inconnu:123"), null);
});

test("normTitle rapproche les titres entre sources", () => {
  assert.equal(normTitle("Dune (2021)"), normTitle("DUNE"));
  assert.equal(normTitle("One Piece — Saison 1 VOSTFR"), normTitle("One Piece"));
  assert.equal(normTitle("The Dark Knight"), normTitle("the dark knight"));
  assert.notEqual(normTitle("Dune"), normTitle("Dune : Deuxième partie"));
});

test("identifiants d'épisodes auto-inversables", () => {
  const slug = "mewdew:m-123";
  const base = "saison1/vostfr";
  const id = makeEpisodeId(slug, base, "vf", 12);
  assert.deepEqual(parseEpisodeId(id), { slug, base, lang: "vf", index: 12 });
  assert.equal(parseEpisodeId("autre:chose"), null);
  assert.equal(seasonLabel("film"), "Film");
  assert.equal(seasonLabel("2"), "Saison 2");
  assert.equal(seasonLabel("saison3/vf", "Saison 3"), "Saison 3");
});

test("parseM3u ignore les chaînes exigeant des en-têtes", () => {
  const m3u = `#EXTM3U
#EXTINF:-1 tvg-id="tf1.fr" tvg-logo="https://x/tf1.png" group-title="General",TF1
https://example.com/tf1.m3u8
#EXTINF:-1 group-title="News",Chaîne protégée
#EXTVLCOPT:http-referrer=https://example.com
https://example.com/protected.m3u8
#EXTINF:-1 group-title="Sports;Foot",Canal+
https://example.com/canal.m3u8
`;
  const channels = parseM3u(m3u);
  assert.equal(channels.length, 2);
  assert.equal(channels[0].name, "TF1");
  assert.equal(channels[0].group, "Généraliste");
  assert.equal(channels[0].tvgId, "tf1.fr");
  assert.equal(channels[1].group, "Sport");
  assert.equal(categoryOf("Entertainment;Culture"), "Divertissement");
  assert.equal(categoryOf(undefined), "Autres");
});

test("parseLogos lit les logos de titre TMDB (HTML et relais Markdown)", () => {
  const html =
    '<li data-image-kind="title_logo" data-image-url="https://image.tmdb.org/t/p/original/abc.png" data-image-width="1996" data-image-height="365" data-language="fr-FR">';
  assert.deepEqual(parseLogos(html, "fr-FR"), [
    { url: "https://image.tmdb.org/t/p/original/abc.png", width: 1996, height: 365, lang: "fr-FR" },
  ]);
  const md =
    '[![Image 5: Dune](https://media.themoviedb.org/t/p/w500/abc.png)](https://image.tmdb.org/t/p/original/abc.png "Afficher l\'original") [1996x365](https://image.tmdb.org/t/p/original/abc.png "Afficher l\'original")';
  assert.deepEqual(parseLogos(md, "fr-FR"), [
    { url: "https://image.tmdb.org/t/p/original/abc.png", width: 1996, height: 365, lang: "fr-FR" },
  ]);
});

test("extractFromHtml lit un flux direct et décompacte p.a.c.k.e.r.", () => {
  assert.deepEqual(
    extractFromHtml(`<script>file: "https://cdn.example.com/video.mp4?x=1"</script>`),
    {
      url: "https://cdn.example.com/video.mp4?x=1",
      kind: "mp4",
    },
  );
  assert.equal(extractFromHtml(`<img src="https://cdn.example.com/poster.jpg">`), null);
  const packed = `eval(function(p,a,c,k,e,d){return p}('var u="https://cdn.example.com/live/stream.m3u8";',1,1,'x'.split('|'),0,{}))`;
  assert.ok(unpack(packed)?.includes("stream.m3u8"));
});

test("Fluxora : catalogue public et iframe sans jeton pk", () => {
  const cat = parseCatalogue(
    JSON.stringify({
      pages: 12,
      items: [
        {
          tmdb: 224377,
          type: "tv",
          title: "Harry Potter",
          year: 2026,
          poster: "/4NqpRFYM63YrBhWhdQC1rIM3836.jpg",
        },
        { tmdb: 550, type: "movie", title: "Fight Club", year: 1999 },
        { title: "Sans TMDB", year: 2026 },
      ],
    }),
  );
  assert.equal(cat.totalPages, 12);
  assert.equal(cat.items.length, 2);
  assert.deepEqual(cat.items[0], {
    externalId: "tv/224377",
    title: "Harry Potter",
    kind: "series",
    year: 2026,
    tmdbId: 224377,
    image: "https://image.tmdb.org/t/p/w342/4NqpRFYM63YrBhWhdQC1rIM3836.jpg",
  });
  assert.equal(toItem({ tmdb: 550, type: "movie", title: "Fight Club" })?.kind, "movie");
  assert.deepEqual(parseCatalogue("pas du json"), { items: [], totalPages: 1 });
  assert.equal(
    embedUrl("tv/224377", "1", 1, "dub"),
    "https://fluxora.sbs/embed/zenix?tmdb=224377&type=tv&lang=vf&season=1&episode=1",
  );
  assert.equal(
    embedUrl("movie/550", "film", 1, "sub"),
    "https://fluxora.sbs/embed/zenix?tmdb=550&type=movie&lang=vo",
  );
  assert.equal(embedUrl("tv/224377", "0", 1, "dub"), null);
  assert.equal(shouldEmbed(JSON.stringify({ available: true, should_embed: true })), true);
  assert.equal(shouldEmbed(JSON.stringify({ available: null, pending: true })), true);
  assert.equal(shouldEmbed(JSON.stringify({ available: false })), false);
  assert.equal(shouldEmbed(""), true);
  assert.equal(fluxora.enabled, true);
});
