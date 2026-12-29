/** Sources de catalogue (les mêmes adaptateurs que Xstream). Métadonnées statiques, côté client. */
export const SOURCES = {
  "anime-sama": {
    id: "anime-sama",
    name: "Anime-Sama",
    url: "https://anime-sama.tv",
    content: "Animes VOSTFR/VF et scans",
  },
  mewdew: {
    id: "mewdew",
    name: "Mewdew",
    url: "https://mewdew.xyz",
    content: "Films, séries et animes",
  },
  miaw: { id: "miaw", name: "Miaw", url: "https://miaw.tv", content: "Catalogue" },
  bodlav: {
    id: "bodlav",
    name: "Bodlav",
    url: "https://www.bodlav.com",
    content: "Films et séries",
  },
  movix: { id: "movix", name: "Movix", url: "https://movix-vostfr.lol", content: "Catalogue" },
  watchill: {
    id: "watchill",
    name: "Watchill",
    url: "https://www.watchill.online",
    content: "Désactivé",
  },
  streamflix: {
    id: "streamflix",
    name: "Stream-Flix",
    url: "https://stream-flix.buzz",
    content: "Films",
  },
  zenix: { id: "zenix", name: "Zenix", url: "https://zenix.icu", content: "Films et séries" },
  cpasmieux: {
    id: "cpasmieux",
    name: "CpasMieux",
    url: "https://www.cpasmieux.is",
    content: "Films et séries",
  },
  metaflix: {
    id: "metaflix",
    name: "Metaflix",
    url: "https://metaflix.cc",
    content: "Films et séries",
  },
  webflix: {
    id: "webflix",
    name: "Webflix",
    url: "https://webflix.bond",
    content: "Films et séries",
  },
  kalkov: { id: "kalkov", name: "Kalkov", url: "https://kalkov.com", content: "Films et séries" },
  mivdor: { id: "mivdor", name: "Mivdor", url: "https://mivdor.com", content: "Films et séries" },
  ivdid: { id: "ivdid", name: "Ivdid", url: "https://ivdid.com", content: "Films et séries" },
  pikrov: { id: "pikrov", name: "Pikrov", url: "https://pikrov.com", content: "Films et séries" },
  modmiv: {
    id: "modmiv",
    name: "Modmiv",
    url: "https://www.modmiv.com",
    content: "Films et séries",
  },
  zagziv: { id: "zagziv", name: "Zagziv", url: "https://zagziv.fr", content: "Catalogue" },
  fexini: { id: "fexini", name: "Fexini", url: "https://www.fexini.fr", content: "Catalogue" },
  lilystream: {
    id: "lilystream",
    name: "Lilystream",
    url: "https://lilystream.net",
    content: "Films et séries",
  },
} as const;

export type SourceId = keyof typeof SOURCES;

export const SOURCE_LIST = Object.values(SOURCES);

export const sourceName = (id?: string) =>
  (id && SOURCES[id as SourceId]?.name) || id || "Source inconnue";
