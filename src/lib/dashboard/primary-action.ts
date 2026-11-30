/**
 * Bouton plein d'Aujourd'hui. Hors jour de cours : préparer. Le jour même : commencer le cours.
 * Après l'heure de fin, tant que la séance n'est pas clôturée : clôturer.
 */
export interface SessionActionInput {
  moduleId: string;
  courseId: string;
  isToday: boolean;
  /** Heure de fin « HH:MM », et heure actuelle à Paris. */
  endTime: string | null;
  now: string;
}

export function sessionPrimaryAction(i: SessionActionInput): {
  id: "t-prep" | "t-start" | "t-reopen";
  label: string;
  href: string;
} {
  const base = `/modules/${i.moduleId}/courses/${i.courseId}`;
  if (!i.isToday) return { id: "t-prep", label: "Préparer la séance", href: `${base}#deroule` };
  if (i.endTime && i.endTime.slice(0, 5) <= i.now)
    return { id: "t-reopen", label: "Clôturer la séance", href: `${base}/close` };
  return { id: "t-start", label: "Commencer le cours", href: `${base}/start` };
}
