import type { Provider } from "./types";

// watchill.online : SPA React dont la page d'accueil est quasi vide. Analyse du bundle :
//  - catalogue/recherche/fiches = appels directs à l'API TMDB avec la clé embarquée du site (pas d'API
//    Watchill publique ; réutiliser sa clé n'est pas légitime, et TMDB est déjà exploité ailleurs) ;
//  - lecteurs = https://api.watchill.online/x/sources, protégé (401 Basic sans jeton) et dont le jeton
//    « human-pass » n'est délivré qu'après un défi Cloudflare Turnstile dans le navigateur.
// Aucune donnée exploitable sans contourner cette protection : adaptateur désactivé, rien n'est reproduit.
export const WATCHILL_API_PROTECTED = "https://api.watchill.online/x/sources";

/** Détecte dans le HTML d'accueil la dépendance au défi Turnstile (utilisé pour surveiller un changement). */
export function usesTurnstile(html: string): boolean {
  return /challenges\.cloudflare\.com/.test(html);
}

export const watchill: Provider = {
  id: "watchill",
  name: "Watchill",
  baseUrl: "https://www.watchill.online/",
  enabled: false,
};
