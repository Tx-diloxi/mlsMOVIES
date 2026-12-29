import { createRootRoute, HeadContent, redirect, Scripts } from "@tanstack/react-router";
import { AppProviders } from "@/components/providers";
import { AppShell } from "@/components/app-shell";
import { THEME_BOOT_SCRIPT } from "@/lib/settings-store";
import { fetchAccessState } from "@/lib/anime/functions";
import appCss from "../styles.css?url";

const APP_NAME = "mlsMOVIES";

export const Route = createRootRoute({
  beforeLoad: async ({ location }) => {
    if (location.pathname === "/access" || location.pathname.startsWith("/api/")) return;
    let authenticated = false;
    if (typeof window === "undefined") {
      const state = await fetchAccessState();
      authenticated = state.authenticated;
    } else {
      const res = await fetch("/api/access");
      authenticated = Boolean(((await res.json()) as { authenticated?: boolean }).authenticated);
    }
    if (!authenticated) {
      throw redirect({
        to: "/access",
        search: { next: location.href },
      });
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      { name: "theme-color", content: "#020203" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "referrer", content: "no-referrer" },
      {
        name: "description",
        content:
          "mlsMOVIES — films, séries, animes et TV en direct réunis depuis plusieurs sources, lecteur intégré et reprise de lecture.",
      },
    ],
    scripts: [{ children: THEME_BOOT_SCRIPT }],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,500..800&family=Inter:wght@400;500;600;700;800&family=Outfit:wght@400..800&family=Playfair+Display:wght@600;700;800&family=Space+Mono:wght@400;700&family=Monoton&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    <html lang="fr" className="antialiased" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="bg-bg text-fg">
        <AppProviders>
          <AppShell />
        </AppProviders>
        <Scripts />
      </body>
    </html>
  );
}
