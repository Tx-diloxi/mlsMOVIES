import type { ReactNode } from "react";
import { Lampion, type LampionPose } from "@/components/lampion";

/** Lampion et un message : rien trouvé, page introuvable, panne… */
export function EmptyState({
  pose = "sad",
  label,
  title,
  children,
}: {
  pose?: LampionPose;
  label: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <Lampion pose={pose} label={label} className="h-36 w-auto overflow-visible" />
      <h2 className="section-title">{title}</h2>
      {children ? <div className="max-w-md text-sm text-muted">{children}</div> : null}
    </div>
  );
}

/** Chargement dans une page (liste qui arrive) : Lampion cherche avec sa loupe. */
export function LampionLoading({ text = "Lampion cherche…" }: { text?: string }) {
  return (
    <div className="mb-6 flex items-center gap-3 text-sm text-muted" role="status">
      <Lampion pose="search" label="Lampion cherche avec sa loupe" className="h-14 w-auto overflow-visible" />
      {text}
    </div>
  );
}

/** Chargement d'une page entière : Lampion cherche, au centre, rien d'autre. */
export function PageLoader({ text = "Lampion cherche…" }: { text?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fade-in flex min-h-[70svh] flex-col items-center justify-center gap-5 px-6 text-center"
    >
      <Lampion pose="search" label="Lampion cherche avec sa loupe" className="h-32 w-auto overflow-visible" />
      <p className="text-[15px] text-muted">{text}</p>
    </div>
  );
}
