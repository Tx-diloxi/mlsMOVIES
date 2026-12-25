import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "system" | "dark" | "light";
export type TitleFont = "anybody" | "inter" | "outfit" | "serif" | "mono" | "custom";

export const TITLE_FONTS: { value: TitleFont; label: string }[] = [
  { value: "anybody", label: "Anybody (affiche condensée)" },
  { value: "inter", label: "Inter (moderne)" },
  { value: "outfit", label: "Outfit (arrondie)" },
  { value: "serif", label: "Playfair (éditoriale)" },
  { value: "mono", label: "Space Mono (machine à écrire)" },
  { value: "custom", label: "Personnalisée (URL)" },
];

/** Seules les URLs HTTPS de fichiers de police sont acceptées pour la police personnalisée. */
export function isValidFontUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && /\.(woff2?|ttf|otf)(?:\?.*)?$/i.test(u.pathname);
  } catch {
    return false;
  }
}

type SettingsState = {
  theme: Theme;
  /** Police des titres (h1, h2, une, titres de section, logo). */
  titleFont: TitleFont;
  /** URL d'un fichier .woff2/.woff/.ttf/.otf quand titleFont === "custom". */
  customFontUrl: string;
  setTitleFont: (font: TitleFont) => void;
  setCustomFontUrl: (url: string) => void;
  /** Fait défiler automatiquement les cartes « À découvrir ». */
  heroAutoplay: boolean;
  /** Saute le générique tout seul au début d'une vidéo directe (les lecteurs intégrés ne le permettent pas). */
  autoSkipIntro: boolean;
  /** Lecteur de scans : défilement vertical ou une planche à la fois. */
  scanMode: "scroll" | "pages";
  /** Enchaîne l'épisode suivant (avec compte à rebours) à la fin d'une vidéo directe. */
  autoNext: boolean;
  /** Qualité préférée des flux adaptatifs (hauteur en px) ; 0 = automatique. */
  hlsHeight: number;
  /** Sens de lecture des scans en page par page : gauche→droite ou droite→gauche (manga). */
  scanDirection: "ltr" | "rtl";
  /** Page par page sur grand écran : deux planches côte à côte. */
  scanSpread: boolean;
  /** Notification quand un épisode d'une série suivie sort (l'app doit être ouverte). */
  notifyReleases: boolean;
  /** Calendrier : seulement les séries suivies. */
  planningMine: boolean;
  setAutoNext: (value: boolean) => void;
  setHlsHeight: (value: number) => void;
  setScanDirection: (value: "ltr" | "rtl") => void;
  setScanSpread: (value: boolean) => void;
  setNotifyReleases: (value: boolean) => void;
  setPlanningMine: (value: boolean) => void;
  setScanMode: (mode: "scroll" | "pages") => void;
  setAutoSkipIntro: (value: boolean) => void;
  setTheme: (theme: Theme) => void;
  setHeroAutoplay: (value: boolean) => void;
};

/** Durée d'un générique : le bouton avance d'autant. */
export const INTRO_SECONDS = 85;

export const SETTINGS_KEY = "mlsmovies.settings.v1";

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      titleFont: "anybody",
      customFontUrl: "",
      setTitleFont: (titleFont) => set({ titleFont }),
      setCustomFontUrl: (customFontUrl) => set({ customFontUrl }),
      heroAutoplay: true,
      autoSkipIntro: false,
      scanMode: "scroll",
      autoNext: true,
      hlsHeight: 0,
      scanDirection: "ltr",
      scanSpread: false,
      notifyReleases: false,
      planningMine: false,
      setAutoNext: (autoNext) => set({ autoNext }),
      setHlsHeight: (hlsHeight) => set({ hlsHeight }),
      setScanDirection: (scanDirection) => set({ scanDirection }),
      setScanSpread: (scanSpread) => set({ scanSpread }),
      setNotifyReleases: (notifyReleases) => set({ notifyReleases }),
      setPlanningMine: (planningMine) => set({ planningMine }),
      setScanMode: (scanMode) => set({ scanMode }),
      setAutoSkipIntro: (autoSkipIntro) => set({ autoSkipIntro }),
      setTheme: (theme) => set({ theme }),
      setHeroAutoplay: (heroAutoplay) => set({ heroAutoplay }),
    }),
    { name: SETTINGS_KEY, skipHydration: true },
  ),
);

/** Thème réellement affiché : « système » suit le réglage de l'appareil. */
export function resolveTheme(theme: Theme): "dark" | "light" {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/**
 * Appliqué avant le premier rendu (script dans <head>) pour éviter un flash au mauvais thème.
 * Doit rester autonome : il est sérialisé tel quel dans la page.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var t="system",f="anybody";var raw=localStorage.getItem(${JSON.stringify(SETTINGS_KEY)});if(raw){var s=JSON.parse(raw);if(s&&s.state){if(s.state.theme)t=s.state.theme;if(s.state.titleFont)f=s.state.titleFont}}var d=t==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):t;document.documentElement.dataset.theme=d;document.documentElement.dataset.titleFont=f;document.documentElement.style.colorScheme=d}catch(e){}})()`;
