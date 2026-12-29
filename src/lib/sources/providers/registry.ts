import { animeSama } from "./anime-sama";
import { cpasmieux } from "./cpasmieux";
import { fexini } from "./fexini";
import { gateProvider } from "./gate-cms";
import { miaw } from "./miaw";
import { movix } from "./movix";
import { zagziv } from "./zagziv";
import { mewdew } from "./mewdew";
import { streamflix } from "./streamflix";
import { metaflix } from "./metaflix";
import { webflix } from "./webflix";
import { watchill } from "./watchill";
import { zenix } from "./zenix";
import { lilystream } from "./lilystream";
import { fluxora } from "./fluxora";
import type { Provider } from "./types";

/** Les sites du README. Un site sans lecteur exploitable porte `metadataOnly` ; un site bloqué est `enabled: false`. */
export const providers: Provider[] = [
  animeSama,
  mewdew,
  miaw,
  gateProvider("bodlav", "https://www.bodlav.com/"),
  movix,
  watchill,
  streamflix,
  zenix,
  cpasmieux,
  metaflix,
  webflix,
  gateProvider("kalkov", "https://kalkov.com/"),
  gateProvider("mivdor", "https://mivdor.com/"),
  gateProvider("ivdid", "https://ivdid.com/"),
  gateProvider("pikrov", "https://pikrov.com/"),
  gateProvider("modmiv", "https://www.modmiv.com/"),
  zagziv,
  fexini,
  lilystream,
  fluxora,
];

export const getProvider = (id: string) => providers.find((p) => p.id === id);
