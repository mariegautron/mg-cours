import { cn } from "@/lib/utils";

/** Compteur de travail (18 px) : lavande sur l'élément ouvert, gris ailleurs, rien à zéro. */
export function WorkBadge({
  count,
  active,
  label,
}: {
  count: number;
  active: boolean;
  /** Ce que compte la pastille, pour les lecteurs d'écran : « copies à corriger ». */
  label: string;
}) {
  if (count === 0) return null;
  return (
    <span
      className={cn(
        "inline-grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-sm px-1 text-[0.6875rem] font-semibold tabular-nums",
        active ? "bg-primary text-primary-foreground" : "bg-track text-muted-foreground",
      )}
    >
      <span>
        {count}
        <span className="sr-only"> {label}</span>
      </span>
    </span>
  );
}
