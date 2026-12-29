import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Film, Palette as PaletteIcon, Play, Search, Settings, Tv } from "lucide-react";
import { fetchSearch } from "@/lib/anime/functions";
import { useLibraryStore } from "@/lib/anime/library-store";
import { resumeItems, resumeTarget } from "@/lib/anime/resume";
import { useSettingsStore } from "@/lib/settings-store";
import { useDebounced } from "@/lib/use-debounced";
import { cn } from "@/lib/utils";

type Entry = { key: string; label: string; hint?: string; icon?: typeof Search; run: () => void };

/** Palette façon Spotlight : Ctrl K (ou Cmd K) la présente, Échap la ferme. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Le contenu n'existe que ouvert : ses abonnements au stockage ne tournent pas le reste du temps.
  return open ? <PaletteDialog close={() => setOpen(false)} /> : null;
}

function PaletteDialog({ close }: { close: () => void }) {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const debounced = useDebounced(value, 250);
  const query = debounced.trim();

  const progress = useLibraryStore((s) => s.progress);
  const reading = useLibraryStore((s) => s.reading);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    requestAnimationFrame(() => input.current?.focus());
  }, []);

  const results = useQuery({
    queryKey: ["search", query],
    queryFn: () => fetchSearch({ data: { query } }),
    enabled: query.length > 1,
  });
  const go = (fn: () => void) => () => {
    close();
    fn();
  };

  const resumable = resumeItems(progress, reading);
  const matches = (results.data ?? []).slice(0, 6);
  const entries: Entry[] =
    query.length > 1
      ? matches.map((a) => {
          const last = resumable.find((r) => r.slug === a.slug);
          return {
            key: a.slug,
            icon: Film,
            label: a.title,
            hint: last ? `Reprendre ${last.caption}` : a.caption,
            run: go(() =>
              last
                ? void navigate(resumeTarget(last))
                : void navigate({
                    to: "/title/$id",
                    params: { id: a.slug },
                    search: { title: a.title },
                  }),
            ),
          };
        })
      : [
          ...resumable.slice(0, 4).map<Entry>((r) => ({
            key: `r-${r.key}`,
            icon: Play,
            label: r.title,
            hint: `Reprendre ${r.caption}`,
            run: go(() => void navigate(resumeTarget(r))),
          })),
          {
            key: "a-search",
            label: "Explorer le catalogue",
            icon: Search,
            run: go(() => void navigate({ to: "/search", search: { q: "" } })),
          },
          {
            key: "a-tv",
            label: "TV en direct",
            icon: Tv,
            run: go(() => void navigate({ to: "/tv" })),
          },
          {
            key: "a-import",
            label: "Importer une sauvegarde",
            icon: Settings,
            run: go(() => void navigate({ to: "/settings" })),
          },
          {
            key: "a-theme",
            label: "Changer de thème",
            icon: PaletteIcon,
            run: go(() => setTheme(theme === "light" ? "dark" : "light")),
          },
        ];

  return (
    <div
      className="fade-in fixed inset-0 z-[60] flex overscroll-contain items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm sm:pt-[15vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Recherche rapide"
        className="glass-strong zoom-in w-full max-w-[560px] overflow-hidden rounded-panel"
      >
        <div className="flex h-16 items-center gap-3 border-b border-border px-5 sm:h-[68px] sm:px-6">
          <Search className="size-5 shrink-0 text-accent" />
          <input
            ref={input}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setCursor(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setCursor((c) => Math.min(entries.length - 1, c + 1));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              }
              if (event.key === "Enter") entries[cursor]?.run();
            }}
            placeholder="Rechercher un film, une série ou une action…"
            aria-label="Rechercher un titre ou une action"
            className="h-full w-full border-0 bg-transparent text-[17px] text-fg outline-none placeholder:text-muted"
          />
          <kbd className="hidden shrink-0 rounded-xs bg-fill px-1.5 py-1 font-mono text-[11px] text-muted sm:block">
            Échap
          </kbd>
        </div>
        <ul className="max-h-[min(52vh,420px)] overflow-y-auto p-2">
          {query.length > 1 && results.isFetching ? (
            <li className="px-4 py-3 text-[14px] text-muted">Recherche sur les sources…</li>
          ) : null}
          {query.length > 1 && !results.isFetching && !results.data?.length ? (
            <li className="px-4 py-3 text-[14px] text-muted">Aucun résultat</li>
          ) : null}
          {entries.map((entry, i) => {
            const Icon = entry.icon;
            const selected = i === cursor;
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  onMouseEnter={() => setCursor(i)}
                  onClick={entry.run}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 rounded-full px-4 text-left text-[15px] transition-colors",
                    selected ? "bg-fill text-fg" : "text-fg/85 hover:bg-fill-soft",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full",
                      selected ? "bg-accent text-accent-fg" : "bg-fill text-muted",
                    )}
                  >
                    {Icon ? <Icon className="size-4" /> : <Film className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{entry.label}</span>
                  {entry.hint ? (
                    <span className="max-w-[45%] truncate text-[13px] text-muted">
                      {entry.hint}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="hidden items-center gap-4 border-t border-border px-6 py-3 text-[12px] text-muted sm:flex">
          <span className="flex items-center gap-1.5">
            <kbd className="rounded-xs bg-fill px-1.5 py-0.5 font-mono">↑↓</kbd>
            Naviguer
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded-xs bg-fill px-1.5 py-0.5 font-mono">Entrée</kbd>
            Ouvrir
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <kbd className="rounded-xs bg-fill px-1.5 py-0.5 font-mono">Ctrl K</kbd>
            Fermer
          </span>
        </div>
      </div>
    </div>
  );
}
