/**
 * Paliers d'un critère : repère un saut trop grand, pour proposer un palier intermédiaire.
 * Fonctions pures ; l'alerte ne bloque jamais l'enregistrement.
 */
import { formatNumber } from "@/lib/format";

export interface LevelGap {
  /** Palier au-dessus et au-dessous du saut (0 s'il n'y a rien dessous). */
  high: number;
  low: number;
  max: number;
  /** Valeur proposée pour le palier intermédiaire (au demi-point). */
  suggested: number;
}

/**
 * Premier saut à signaler : le palier le plus bas non nul vaut au moins la moitié du critère, ou
 * l'écart entre deux paliers consécutifs (0 compris) dépasse la moitié du maximum.
 */
export function findLevelGap(points: readonly number[]): LevelGap | null {
  const values = [...new Set(points.filter((p) => Number.isFinite(p) && p > 0))].sort(
    (a, b) => b - a,
  );
  // Un seul palier (tout ou rien) est un choix voulu : rien à signaler.
  if (values.length < 2) return null;
  const max = values[0];
  const gap = (high: number, low: number): LevelGap | null => {
    const suggested = Math.round(high + low) / 2;
    return suggested > low && suggested < high ? { high, low, max, suggested } : null;
  };
  const lowest = values[values.length - 1];
  if (lowest >= max / 2) return gap(lowest, 0);
  for (let i = 0; i < values.length; i += 1) {
    const low = values[i + 1] ?? 0;
    if (values[i] - low > max / 2) return gap(values[i], low);
  }
  return null;
}

const pts = (n: number) => `${formatNumber(n)} point${n >= 2 ? "s" : ""}`;

/** Phrase de l'alerte, avec la proposition. */
export function levelGapMessage(gap: LevelGap): string {
  const intro =
    gap.low === 0
      ? `Sur ce critère de ${pts(gap.max)}, le palier le plus bas rapporte déjà ${pts(gap.high)}, et rien n’existe entre ${formatNumber(gap.high)} et 0.`
      : `Sur ce critère de ${pts(gap.max)}, rien n’existe entre ${formatNumber(gap.high)} et ${formatNumber(gap.low)}.`;
  return `${intro} Ajoute un palier à ${formatNumber(gap.suggested)} ?`;
}

/** Position où insérer le palier proposé, en gardant l'ordre (croissant ou décroissant) de la grille. */
export function insertIndex(points: readonly number[], value: number): number {
  const descending = points.length < 2 || points[0] >= points[points.length - 1];
  const at = points.findIndex((p) => (descending ? p < value : p > value));
  return at === -1 ? points.length : at;
}
