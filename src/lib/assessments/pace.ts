/** Rythme de correction : quand ce sera fini, d'après les jours où des copies ont été notées. */
import { todayInParis } from "@/lib/modules/next-session";

export interface PaceInput {
  /** Moment où chaque copie notée a été créée (dates ISO). */
  gradedAt: readonly string[];
  remaining: number;
  /** Aujourd'hui à Paris (AAAA-MM-JJ). */
  today: string;
}

/**
 * Jour de fin au rythme moyen des jours de correction, `null` sans assez d'éléments (moins de trois
 * copies notées, ou rien à corriger).
 */
export function expectedEnd(i: PaceInput): string | null {
  if (i.remaining <= 0 || i.gradedAt.length < 3) return null;
  const days = new Set(i.gradedAt.map((iso) => todayInParis(new Date(iso))));
  const perDay = i.gradedAt.length / days.size;
  const needed = Math.ceil(i.remaining / perDay);
  // Déjà corrigé aujourd'hui : le compte repart demain.
  const offset = days.has(i.today) ? needed : needed - 1;
  return new Date(Date.parse(`${i.today}T12:00:00Z`) + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** « aujourd'hui », « mercredi » (dans la semaine), sinon « le 12 décembre ». */
export function endLabel(end: string, today: string): string {
  const days = Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000);
  if (days <= 0) return "aujourd’hui";
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Date(`${end}T12:00:00Z`).toLocaleDateString("fr-FR", {
      ...options,
      timeZone: "Europe/Paris",
    });
  return days < 7 ? format({ weekday: "long" }) : `le ${format({ day: "numeric", month: "long" })}`;
}
