import {
  Coffee,
  Dumbbell,
  Ghost,
  Heart,
  Laugh,
  Sparkles,
  Swords,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Ambiances : chaque tuile ouvre un genre du catalogue d'anime-sama. */
export const MOODS: {
  genre: string;
  label: string;
  icon: LucideIcon;
}[] = [
  {
    genre: "Action",
    label: "Action",
    icon: Swords,
  },
  {
    genre: "Fantasy",
    label: "Fantasy",
    icon: Sparkles,
  },
  {
    genre: "Slice of Life",
    label: "Détente",
    icon: Coffee,
  },
  {
    genre: "Sport",
    label: "Sport",
    icon: Dumbbell,
  },
  {
    genre: "Romance",
    label: "Romance",
    icon: Heart,
  },
  {
    genre: "Comédie",
    label: "Comédie",
    icon: Laugh,
  },
  {
    genre: "Isekai",
    label: "Isekai",
    icon: WandSparkles,
  },
  {
    genre: "Horreur",
    label: "Frissons",
    icon: Ghost,
  },
];

export function MoodTiles({ active, onPick }: { active: string; onPick: (genre: string) => void }) {
  return (
    <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
      {MOODS.map((m, i) => {
        const Icon = m.icon;
        const selected = active === m.genre;
        return (
          <button
            key={m.genre}
            style={{ "--i": i } as React.CSSProperties}
            type="button"
            aria-pressed={selected}
            onClick={() => onPick(selected ? "" : m.genre)}
            className={cn(
              "surface-soft group relative flex h-28 flex-col justify-between rounded-card p-4 text-left text-fg transition-[transform,background-color] duration-[var(--motion-quick)] ease-[var(--ease-out)] hover:bg-fill-hover active:scale-[0.97]",
              selected && "bg-accent text-accent-fg hover:bg-accent-hover",
            )}
          >
            <span className="relative flex size-10 items-center justify-center rounded-full bg-fill">
              <Icon className="size-[18px]" strokeWidth={1.9} />
            </span>
            <span className="relative text-[16px] leading-tight font-medium">{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}
