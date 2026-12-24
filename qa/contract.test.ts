import assert from "node:assert/strict";
import test from "node:test";
import { getCatalogue, getTitle, searchAll } from "../src/lib/sources/aggregate";
import { getTv } from "../src/lib/sources/tv";

/** Contrat en direct : au moins quelques sources répondent et le rapprochement fonctionne. */
test("catalogue agrégé et recherche", { timeout: 60_000 }, async () => {
  const cat = await getCatalogue({ page: 1 });
  assert.ok(cat.items.length > 10, "trop peu de titres dans le catalogue");
  assert.ok(cat.providers.filter((p) => !p.error && p.count > 0).length >= 3, "moins de 3 sources actives");
  const first = cat.items[0];
  assert.ok(first.id.includes(":") && first.title, "carte incomplète");
  const details = await getTitle(first.id, first.title);
  assert.ok(details && details.seasons.length > 0, "fiche invalide");
  const search = await searchAll("Dune");
  assert.ok(search.items.some((i) => /dune/i.test(i.title)), "recherche « Dune » sans résultat pertinent");
});

test("playlists TV en direct", { timeout: 40_000 }, async () => {
  const tv = await getTv();
  assert.ok(tv.channels.length > 20, "trop peu de chaînes");
  assert.ok(tv.categories.length > 3, "trop peu de catégories");
});
