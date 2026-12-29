import { useEffect, useState, type FormEvent } from "react";
import { buttonVariants } from "@/components/ui/button";
import {
  Compass,
  Heart,
  Home,
  Bookmark,
  Search,
  Settings,
  Tv,
  type LucideIcon,
} from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Wordmark } from "@/components/lampion";
import { useScrolled } from "@/lib/use-scrolled";
import { useLibraryStore } from "@/lib/anime/library-store";
import { cn } from "@/lib/utils";

const NAV: {
  to: "/" | "/search" | "/tv" | "/library" | "/settings";
  label: string;
  icon: LucideIcon;
}[] = [
  { to: "/", label: "Accueil", icon: Home },
  { to: "/search", label: "Explorer", icon: Compass },
  { to: "/tv", label: "TV", icon: Tv },
  { to: "/library", label: "Suivi", icon: Bookmark },
  { to: "/settings", label: "Réglages", icon: Settings },
];

/** « Accueil » ne doit s'allumer que sur « / » ; les autres onglets couvrent leurs sous-pages. */
const isActive = (pathname: string, to: string) =>
  to === "/" ? pathname === "/" : pathname.startsWith(to);

function Logo({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="mlsMOVIES, accueil"
      className={cn("wordmark flex min-h-11 items-center rounded-full", className)}
    >
      <Wordmark className="h-7 w-auto" />
    </Link>
  );
}

/** Champ de recherche de la barre du haut : valider ouvre Explorer avec la requête. */
function HeaderSearch() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [shortcut, setShortcut] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("⌘ K");
  }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void navigate({ to: "/search", search: { q: value.trim() } });
  };
  return (
    <form onSubmit={submit} role="search" className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-[18px] -translate-y-1/2 text-fg/70" />
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Un titre, un acteur…"
        aria-label="Rechercher un titre"
        className="h-11 w-full rounded-full bg-fill pr-16 pl-11 text-[15px] text-fg shadow-[inset_0_0_0_1px_var(--color-border)] backdrop-blur-md transition-[background-color,box-shadow] duration-[var(--motion-quick)] outline-none placeholder:text-muted hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-accent/70"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3.5 z-10 -translate-y-1/2 rounded-xs bg-fill px-1.5 py-0.5 font-mono text-[11px] text-muted">
        {shortcut}
      </kbd>
    </form>
  );
}

/** Bureau : wordmark et recherche en haut, navigation dans un dock centré en bas. */
export function DesktopChrome() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const favoriteCount = useLibraryStore((s) => Object.keys(s.favorites).length);
  const scrolled = useScrolled(40);
  const overMedia = !scrolled && (pathname === "/" || pathname.startsWith("/title/"));

  return (
    <>
      <header
        data-chrome
        className={cn(
          "fixed inset-x-0 top-0 z-40 hidden h-20 items-center justify-between gap-6 px-[var(--gutter)] transition-[background-color,color,box-shadow] duration-[var(--motion-fast)] md:flex",
          scrolled ? "glass" : "bg-gradient-to-b from-black/45 to-transparent",
          overMedia && "text-white [&_.wordmark]:text-white",
        )}
      >
        <Logo />
        <div className="flex items-center gap-3">
          <div className="w-[min(340px,32vw)]">
            <HeaderSearch />
          </div>
          <Link
            to="/library"
            aria-label={`Favoris, ${favoriteCount} titres`}
            className={buttonVariants({
              variant: "subtle",
              size: "sm",
              className: "backdrop-blur-md",
            })}
          >
            <Heart className="size-[18px] fill-accent text-accent" />
            <span className="tabular-nums">{favoriteCount}</span>
          </Link>
        </div>
      </header>

      <nav
        data-chrome
        aria-label="Navigation principale"
        className="glass-strong fixed bottom-6 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1 rounded-full p-1.5 md:flex"
      >
        {NAV.map(({ to, label, icon: Icon }) => {
          const active = isActive(pathname, to);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-medium transition-[background-color,color] duration-[var(--motion-quick)]",
                active ? "bg-fill-hover text-fg" : "text-fg/65 hover:bg-fill hover:text-fg",
              )}
            >
              <Icon className="size-5" strokeWidth={1.9} />
              <span className="max-lg:sr-only">{label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/** En-tête compact pour petits écrans : le wordmark, la recherche et les favoris. */
export function MobileHeader() {
  const favoriteCount = useLibraryStore((s) => Object.keys(s.favorites).length);
  const scrolled = useScrolled(24);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Sur une grande image (accueil, fiche), l'en-tête reste blanc tant qu'on n'a pas défilé.
  const overMedia = !scrolled && (pathname === "/" || pathname.startsWith("/title/"));
  const button = cn(
    overMedia ? "scrim" : "surface-soft text-fg",
    "sticky top-0 flex size-11 items-center justify-center rounded-full transition-[transform] duration-[var(--motion-quick)] active:scale-[0.92]",
  );
  return (
    <header
      data-chrome
      className={cn(
        "sticky top-0 z-30 flex h-[calc(var(--nav-h)+env(safe-area-inset-top))] shrink-0 items-center justify-between px-[var(--gutter)] pt-[env(safe-area-inset-top)] transition-[background-color,color] duration-[var(--motion-fast)] md:hidden",
        scrolled ? "glass" : "bg-transparent",
        overMedia && "text-white [&_.wordmark]:text-white",
      )}
    >
      <Logo />
      <div className="flex items-center gap-2">
        <Link to="/search" search={{ q: "" }} aria-label="Rechercher" className={button}>
          <Search className="size-5" />
        </Link>
        <Link to="/library" aria-label={`Favoris, ${favoriteCount} titres`} className={button}>
          <Heart className="size-5" />
        </Link>
      </div>
    </header>
  );
}

/** Barre d'onglets mobile : cinq entrées, l'onglet actif en accent. */
export function MobileNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = NAV.findIndex(({ to }) => isActive(pathname, to));

  return (
    <nav
      data-chrome
      aria-label="Navigation principale"
      className="glass-strong fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 grid h-16 grid-cols-[repeat(5,minmax(0,1fr))] rounded-full p-1 md:hidden"
    >
      {NAV.map(({ to, label, icon: Icon }, i) => (
        <Link
          key={to}
          to={to}
          aria-current={i === active ? "page" : undefined}
          className={cn(
            "relative flex flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-colors duration-[var(--motion-quick)]",
            i === active ? "bg-fill text-accent" : "text-muted",
          )}
        >
          <Icon className="size-[22px]" strokeWidth={1.8} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
