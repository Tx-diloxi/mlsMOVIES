import { useEffect } from "react";
import { isValidFontUrl, resolveTheme, useSettingsStore } from "@/lib/settings-store";

const THEME_COLORS = { dark: "#020203", light: "#f2f2f4" } as const;
const CUSTOM_STYLE_ID = "mlsmovies-custom-title-font";

/** Applique le thème, la police des titres et suit l'appareil en mode « Auto ». */
export function ThemeSync() {
  const theme = useSettingsStore((s) => s.theme);
  const titleFont = useSettingsStore((s) => s.titleFont);
  const customFontUrl = useSettingsStore((s) => s.customFontUrl);

  useEffect(() => {
    const apply = () => {
      const resolved = resolveTheme(theme);
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
      document
        .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
        .forEach((meta) => meta.setAttribute("content", THEME_COLORS[resolved]));
    };
    apply();
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: light)");
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.titleFont = titleFont;
    let style = document.getElementById(CUSTOM_STYLE_ID) as HTMLStyleElement | null;
    const url = titleFont === "custom" && isValidFontUrl(customFontUrl) ? customFontUrl.trim() : "";
    if (url) {
      style ??= document.createElement("style");
      style.id = CUSTOM_STYLE_ID;
      // URL validée : https + extension de police uniquement.
      style.textContent = `@font-face{font-family:"mlsCustomTitle";src:url("${url}");font-display:swap}`;
      document.head.appendChild(style);
    } else {
      style?.remove();
    }
  }, [titleFont, customFontUrl]);

  return null;
}
