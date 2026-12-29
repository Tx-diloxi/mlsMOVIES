export type Kind = "movie" | "series" | "anime" | "scan";
export type Lang = "sub" | "dub";

export interface ProviderItem {
  externalId: string;
  title: string;
  kind: Kind;
  year?: number;
  /** Identifiant TMDB (rapprochement fiable entre sites). tmdbType distingue film et série. */
  tmdbId?: number;
  image?: string;
  banner?: string;
  url?: string;
}

export interface ProviderSeason {
  base: string;
  label: string;
  kind: "video" | "scan";
  langs: string[];
}

export interface ProviderDetails {
  description?: string;
  image?: string;
  banner?: string;
  /** Identifiant TMDB de la fiche (quand le site source l'expose). */
  tmdbId?: number;
  seasons: ProviderSeason[];
}

export interface ProviderStream {
  kind: "mp4" | "hls" | "iframe";
  url: string;
  host: string;
  lang: Lang;
  referer?: string;
}

export interface ProviderScanChapter {
  number: number;
  pages: number;
  pageUrlTemplate: string; // {n} = numéro de planche
}

/** Contrat d'un site source. Un site non implémenté déclare enabled = false. */
export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  enabled: boolean;
  /** Catalogue et fiches seulement : aucun lecteur vidéo exploitable (pas interrogé pour les flux). */
  metadataOnly?: boolean;
  /** Pages du catalogue (1..maxPages) pour la synchronisation. */
  catalogue?(
    page: number,
  ): Promise<{
    items: ProviderItem[];
    hasMore: boolean;
    /** Nombre total de pages, si le site l'annonce (barre de progression). */ totalPages?: number;
  }>;
  search?(query: string): Promise<ProviderItem[]>;
  details?(externalId: string): Promise<ProviderDetails>;
  /** Nombre d'épisodes d'une saison. */
  episodeCount?(externalId: string, seasonBase: string): Promise<number>;
  streams?(
    externalId: string,
    seasonBase: string,
    episode: number,
    lang: Lang,
  ): Promise<ProviderStream[]>;
  scanChapters?(externalId: string, seasonBase: string): Promise<ProviderScanChapter[]>;
}
