import { cn } from "@/lib/utils";

const TONES = {
  ready: "stroke-status-ready",
  published: "stroke-status-published",
  todo: "stroke-status-todo",
  idle: "stroke-status-idle",
} as const;

/**
 * Anneau de progression décoratif (départ à 12 h) : la valeur est toujours écrite à côté, jamais
 * dedans. Sans animation. Tailles : 40 (bande de chiffres), 64 (tuile), 72 (colonne résumé).
 */
export function ProgressRing({
  value,
  max,
  tone,
  size = 40,
  className,
}: {
  value: number;
  max: number;
  tone: keyof typeof TONES;
  size?: 40 | 54 | 64 | 72;
  className?: string;
}) {
  const radius = size / 2 - 5;
  const length = 2 * Math.PI * radius;
  const part = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const circle = { cx: size / 2, cy: size / 2, r: radius, fill: "none", strokeWidth: 5 };
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn("shrink-0", className)}
    >
      <circle {...circle} className="stroke-track" />
      {part > 0 ? (
        <circle
          {...circle}
          className={TONES[tone]}
          strokeLinecap="round"
          strokeDasharray={`${length * part} ${length}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      ) : null}
    </svg>
  );
}

/** Barre d'avancée de 4 px, décorative : le compte est écrit à côté. */
export function ProgressBar({
  value,
  max,
  className,
}: {
  value: number;
  max: number;
  className?: string;
}) {
  const part = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <span aria-hidden className={cn("bg-track block h-1 overflow-hidden rounded-[2px]", className)}>
      <span className="bg-foreground block h-full rounded-[2px]" style={{ width: `${part}%` }} />
    </span>
  );
}
