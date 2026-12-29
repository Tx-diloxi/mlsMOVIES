import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, FileUp, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readingKey, useLibraryStore } from "@/lib/anime/library-store";
import { buildBackup, parseBackup } from "@/lib/anime/backup";
import {
  isValidFontUrl,
  TITLE_FONTS,
  useSettingsStore,
  type Theme,
  type TitleFont,
} from "@/lib/settings-store";
import { useHydrated } from "@/lib/use-hydrated";
import { cn, plural } from "@/lib/utils";
import { Segmented } from "@/components/ui/segmented";
import { LANG_OPTIONS } from "@/lib/anime/lang";

const LANG_CHOICES = [{ value: "auto" as const, label: "Auto" }, ...LANG_OPTIONS];

export const Route = createFileRoute("/settings")({ component: SettingsPage });

/** Événement non standard de Chrome et d'Edge : permet de proposer l'installation depuis la page. */
type InstallPrompt = Event & { prompt: () => Promise<void> };

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="section-title px-1 text-[22px]">{title}</h2>
      <div className="divide-y divide-border overflow-hidden card">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-[15px] font-medium">{label}</p>
        {hint ? <p className="mt-0.5 text-[14px] text-muted">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative flex h-11 w-14 shrink-0 items-center justify-center"
    >
      <span
        className={cn(
          "relative h-8 w-13 rounded-full transition-colors duration-[var(--motion-quick)]",
          checked ? "bg-accent" : "bg-elevated",
        )}
      >
        <span
          className={cn(
            "absolute top-1 left-1 size-6 rounded-full bg-white transition-transform duration-[var(--motion-quick)] ease-[var(--ease-smooth-out)]",
            checked && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

/** Bouton qui demande une seconde pression avant une suppression définitive. */
function ConfirmButton({
  children,
  confirmLabel,
  disabled,
  onConfirm,
}: {
  children: ReactNode;
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(id);
  }, [armed]);
  return (
    <Button
      variant="subtle"
      disabled={disabled}
      className={armed ? "text-danger" : undefined}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : children}
    </Button>
  );
}

/** Exporte la bibliothèque locale. */
function ExportRow() {
  const download = () => {
    const { favorites, progress, reading, statuses } = useLibraryStore.getState();
    const url = URL.createObjectURL(
      new Blob([buildBackup({ favorites, progress, reading, statuses })], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `mlsmovies_sauvegarde_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Row
      label="Exporter ma bibliothèque"
      hint="Télécharge un fichier avec tes favoris, ta progression et tes scans. Réimporte-le ici pour tout retrouver."
    >
      <Button variant="subtle" onClick={download}>
        <Download className="size-5" />
        Exporter
      </Button>
    </Row>
  );
}

function ImportRow() {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const own = parseBackup(text);
      if (!own) throw new Error("Fichier de sauvegarde invalide");
      const result = {
        favorites: Object.values(own.favorites),
        history: Object.values(own.progress),
        reading: Object.values(own.reading),
        skipped: 0,
      };
      const store = useLibraryStore.getState();
      const favorites = { ...store.favorites };
      let added = 0;
      for (const card of result.favorites) {
        if (!favorites[card.slug]) added++;
        favorites[card.slug] ??= card;
      }
      const progress = { ...store.progress };
      let history = 0;
      for (const entry of result.history) {
        if (progress[entry.episodeId]) continue;
        // Une œuvre déjà suivie ici garde sa progression réelle : on n'ajoute que ce qui manque.
        progress[entry.episodeId] = entry;
        history++;
      }
      const reading = { ...store.reading };
      let chapters = 0;
      for (const entry of result.reading) {
        const key = readingKey(entry.slug, entry.base);
        if (reading[key]) continue;
        reading[key] = entry;
        chapters++;
      }
      // Les statuts déjà choisis ici restent ; ceux de la sauvegarde complètent.
      useLibraryStore.setState({
        favorites,
        progress,
        reading,
        statuses: { ...own?.statuses, ...store.statuses },
      });
      setMessage({
        ok: true,
        text: `${plural(added, "favori")} et ${plural(history, "épisode")} et ${plural(chapters, "scan")} ajouté${history + chapters > 1 ? "s" : ""}${result.skipped ? `, ${plural(result.skipped, "ignoré")}` : ""}`,
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Import impossible" });
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <Row
      label="Importer une sauvegarde"
      hint="Choisis un fichier exporté depuis mlsMOVIES : favoris, historique et scans."
    >
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      <Button variant="subtle" onClick={() => input.current?.click()}>
        <FileUp className="size-5" />
        Importer
      </Button>
      {message ? (
        <p
          role="status"
          className={cn("w-full text-[14px]", message.ok ? "text-muted" : "text-danger")}
        >
          {message.text}
        </p>
      ) : null}
    </Row>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "dark", label: "Sombre" },
  { value: "light", label: "Clair" },
];

function InstallRow() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setInstalled(
      window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed)
    return <Row label="Application installée" hint="mlsMOVIES s’ouvre en plein écran." />;
  if (prompt)
    return (
      <Row
        label="Installer l’application"
        hint="Ajoute mlsMOVIES à l’écran d’accueil ou au bureau."
      >
        <Button
          onClick={() => {
            void prompt.prompt();
            setPrompt(null);
          }}
        >
          <Download className="size-5" />
          Installer
        </Button>
      </Row>
    );
  return (
    <Row
      label="Installer l’application"
      hint={
        ios
          ? "Dans Safari, touche Partager puis « Sur l’écran d’accueil »."
          : "Utilise le menu du navigateur, puis « Installer l’application »."
      }
    >
      <Smartphone className="size-5 text-muted" aria-hidden="true" />
    </Row>
  );
}

function SettingsPage() {
  const hydrated = useHydrated();
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const titleFont = useSettingsStore((s) => s.titleFont);
  const setTitleFont = useSettingsStore((s) => s.setTitleFont);
  const customFontUrl = useSettingsStore((s) => s.customFontUrl);
  const setCustomFontUrl = useSettingsStore((s) => s.setCustomFontUrl);
  const heroAutoplay = useSettingsStore((s) => s.heroAutoplay);
  const setHeroAutoplay = useSettingsStore((s) => s.setHeroAutoplay);
  const autoSkipIntro = useSettingsStore((s) => s.autoSkipIntro);
  const setAutoSkipIntro = useSettingsStore((s) => s.setAutoSkipIntro);
  const autoNext = useSettingsStore((s) => s.autoNext);
  const setAutoNext = useSettingsStore((s) => s.setAutoNext);
  const scanDirection = useSettingsStore((s) => s.scanDirection);
  const setScanDirection = useSettingsStore((s) => s.setScanDirection);
  const scanSpread = useSettingsStore((s) => s.scanSpread);
  const setScanSpread = useSettingsStore((s) => s.setScanSpread);
  const lang = useLibraryStore((s) => s.lang);
  const setLang = useLibraryStore((s) => s.setLang);
  const favoriteCount = useLibraryStore((s) => Object.keys(s.favorites).length);
  const historyCount = useLibraryStore((s) => Object.keys(s.progress).length);

  if (!hydrated) return <div className="px-[var(--gutter)] py-8" />;

  return (
    <div className="mx-auto max-w-2xl space-y-10 px-[var(--gutter)] pt-6 pb-16 max-md:pt-2">
      <header className="max-w-2xl">
        <p className="eyebrow mb-3">Préférences</p>
        <h1 className="display-title">Réglages</h1>
        <p className="mt-4 text-[15px] text-muted md:text-[16px]">
          Apparence, lecture, scans et sauvegarde de ta bibliothèque.
        </p>
      </header>

      <Group title="Apparence">
        <Row label="Thème" hint="Auto suit le réglage de ton appareil.">
          <Segmented label="Thème" value={theme} options={THEMES} onChange={setTheme} />
        </Row>
        <Row
          label="Police des titres"
          hint="Appliquée aux titres de pages, sections, affiches et au logo."
        >
          <div className="w-full max-w-xs space-y-2">
            <select
              aria-label="Police des titres"
              value={titleFont}
              onChange={(event) => setTitleFont(event.target.value as TitleFont)}
              className="h-11 w-full rounded-full bg-fill px-4 text-[14px] font-medium text-fg outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
            >
              {TITLE_FONTS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {titleFont === "custom" ? (
              <input
                type="url"
                value={customFontUrl}
                onChange={(event) => setCustomFontUrl(event.target.value)}
                placeholder="https://…/ma-police.woff2"
                aria-label="URL de la police personnalisée"
                className="h-11 w-full rounded-full bg-fill px-4 text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
              />
            ) : null}
            {titleFont === "custom" && customFontUrl.trim() && !isValidFontUrl(customFontUrl) ? (
              <p className="text-[13px] text-danger">
                URL HTTPS attendue, se terminant par .woff2, .woff, .ttf ou .otf.
              </p>
            ) : null}
            <p className="text-[22px] leading-tight" style={{ fontFamily: "var(--font-display)" }}>
              Aperçu · mlsMOVIES
            </p>
          </div>
        </Row>
        <Row label="Défilement de la une" hint="Fait défiler les affiches de la page d’accueil.">
          <Switch label="Défilement de la une" checked={heroAutoplay} onChange={setHeroAutoplay} />
        </Row>
      </Group>

      <Group title="Lecture">
        <Row
          label="Langue par défaut"
          hint="Auto : la VF quand elle existe, sinon le VOSTFR. Appliquée aux listes d’épisodes et au lecteur."
        >
          <Segmented
            label="Langue par défaut"
            value={lang}
            options={LANG_CHOICES}
            onChange={setLang}
          />
        </Row>
        <Row
          label="Passer le générique automatiquement"
          hint="Saute 1 min 25 au début d’un épisode. Ne fonctionne qu’avec les lecteurs directs, pas avec les lecteurs intégrés."
        >
          <Switch
            label="Passer le générique automatiquement"
            checked={autoSkipIntro}
            onChange={setAutoSkipIntro}
          />
        </Row>
        <Row
          label="Épisode suivant automatique"
          hint="À la fin d’une vidéo directe, lance l’épisode suivant après 10 secondes (annulable)."
        >
          <Switch label="Épisode suivant automatique" checked={autoNext} onChange={setAutoNext} />
        </Row>
      </Group>

      <Group title="Scans">
        <Row
          label="Sens de lecture"
          hint="En page par page : droite → gauche pour les mangas (touches fléchées et zones de toucher inversées)."
        >
          <Segmented
            label="Sens de lecture"
            value={scanDirection}
            options={[
              { value: "ltr", label: "Gauche → droite" },
              { value: "rtl", label: "Droite → gauche" },
            ]}
            onChange={setScanDirection}
          />
        </Row>
        <Row
          label="Double page"
          hint="Sur grand écran, en page par page : deux planches côte à côte."
        >
          <Switch label="Double page" checked={scanSpread} onChange={setScanSpread} />
        </Row>
      </Group>

      <Group title="Bibliothèque">
        <ExportRow />
        <ImportRow />
        <Row
          label="Historique de lecture"
          hint={`${plural(historyCount, "épisode")} enregistré${historyCount > 1 ? "s" : ""}`}
        >
          <ConfirmButton
            disabled={historyCount === 0}
            confirmLabel="Confirmer"
            onConfirm={() => useLibraryStore.setState({ progress: {} })}
          >
            Effacer
          </ConfirmButton>
        </Row>
        <Row
          label="Favoris"
          hint={`${plural(favoriteCount, "titre")} enregistré${favoriteCount > 1 ? "s" : ""}`}
        >
          <ConfirmButton
            disabled={favoriteCount === 0}
            confirmLabel="Confirmer"
            onConfirm={() => useLibraryStore.setState({ favorites: {} })}
          >
            Effacer
          </ConfirmButton>
        </Row>
      </Group>

      <Group title="Application">
        <InstallRow />
        <Row
          label="Code d’accès"
          hint="Verrouille à nouveau le site (efface le cookie de cette session)."
        >
          <Button
            variant="subtle"
            onClick={() => {
              void fetch("/api/access", { method: "DELETE" }).then(() =>
                window.location.assign("/access"),
              );
            }}
          >
            Se verrouiller
          </Button>
        </Row>
      </Group>

      <Group title="À propos">
        <Row label="mlsMOVIES" hint="Les données restent sur cet appareil." />
        <Row
          label="État des sources"
          hint="Vérifie que les sites sources et les playlists TV répondent."
        >
          <Link to="/status" className="chip">
            Voir
          </Link>
        </Row>
        <Row
          label="Contenu"
          hint="Ce projet n’héberge aucun contenu vidéo. Il relaie des liens publiés par des sites tiers."
        />
      </Group>
    </div>
  );
}
