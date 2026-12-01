/**
 * Plan du module : état unique de chaque séance et barre des heures. Fonctions pures, partagées par
 * la frise de Cette semaine et le tableau de Séances › Plan.
 */
import { calculateDuration, checkPlannedHours } from "@/lib/modules/course-duration";
import { isSessionReady } from "@/lib/prep-status";

export interface PlanSession {
  id: string;
  session_date: string | null;
  start_time: string | null;
  end_time: string | null;
  completion: string | null;
  prep_status: string;
  resources: readonly { status: string }[];
}

/** Une seule pastille par séance : faite, prête, à compléter ou pas commencée. */
export function sessionState(c: PlanSession): {
  state: "ready" | "todo" | "idle";
  label: string;
} {
  if (c.completion) return { state: "ready", label: "Faite" };
  // « Prête » avec une ressource à construire : elle ne pourra pas être projetée.
  if (isSessionReady(c) && c.resources.every((r) => r.status === "ready"))
    return { state: "ready", label: "Prête" };
  if (isSessionReady(c) || c.prep_status === "in_progress")
    return { state: "todo", label: "À compléter" };
  return { state: "idle", label: "Pas commencée" };
}

/** Prochaine séance : la première datée d'aujourd'hui ou plus tard, pas encore clôturée. */
export function nextSessionId(courses: readonly PlanSession[], today: string): string | null {
  return (
    courses
      .filter((c) => !c.completion && c.session_date && c.session_date >= today)
      .sort((a, b) => a.session_date!.localeCompare(b.session_date!))[0]?.id ?? null
  );
}

/**
 * Blocs de la barre des heures (une séance sans horaire n'a pas de bloc). Le reste du volume n'est
 * pas un manque : une partie d'un module peut se faire en autonomie, sans séance dans l'appli.
 * Seul un dépassement (`extra`) est signalé.
 */
export function hoursPlan(courses: readonly PlanSession[], totalHours: number) {
  const blocks = courses.flatMap((c, i) => {
    const hours = calculateDuration(c.start_time, c.end_time);
    return hours ? [{ id: c.id, number: i + 1, hours, done: !!c.completion }] : [];
  });
  const planned = blocks.reduce((n, b) => n + b.hours, 0);
  const check = checkPlannedHours(planned, totalHours);
  return {
    blocks,
    planned,
    rest: Math.max(0, totalHours - planned),
    extra: !check.consistent && check.gap > 0 ? check.gap : 0,
  };
}
