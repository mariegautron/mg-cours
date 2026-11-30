import { cn } from "@/lib/utils";

/**
 * Palier en lettre. « Proposé » : contour pointillé et mot « proposé ». Choisi : plein et
 * « ✓ choisi ». Les deux restent visibles ensemble quand ils diffèrent.
 */
export function LetterChoice({
  letter,
  chosen,
  proposed,
  description,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "type" | "children" | "aria-pressed"> & {
  letter: string;
  chosen: boolean;
  proposed: boolean;
  /** Description du palier, dite aux lecteurs d'écran et au survol. */
  description?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      title={description || undefined}
      className={cn(
        "focus-visible:ring-ring flex min-h-11 min-w-14 flex-col items-center justify-center rounded-lg border-[1.5px] px-1.5 leading-tight focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60",
        chosen
          ? "border-primary bg-primary text-primary-foreground"
          : proposed
            ? "border-primary hover:bg-accent border-dashed"
            : "hover:bg-accent",
        className,
      )}
      {...props}
    >
      <span className="font-heading text-base font-bold">{letter}</span>
      {chosen ? (
        <span className="text-xs">✓ choisi</span>
      ) : proposed ? (
        <span className="text-xs">proposé</span>
      ) : null}
      {description ? <span className="sr-only"> : {description}</span> : null}
    </button>
  );
}
