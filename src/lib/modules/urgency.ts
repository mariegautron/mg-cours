/**
 * Ce qui presse dans un module, dans l'ordre, et les boutons qui en découlent. Fonctions pures,
 * utilisées par Cette semaine, Séances et Aujourd'hui :
 * 1. échéance dépassée (`bad`) ;
 * 2. copies à corriger ou retours à finir (`warn`), puis séances passées à clôturer ;
 * 3. séance dans les 7 jours ;
 * 4. sinon, l'action propre à la page.
 */
import { sessionPrimaryAction } from "@/lib/dashboard/primary-action";
import { daysLabel, type TrameAlertLevel } from "@/lib/ynov/trame";

export interface UrgentAction {
  /** Identifiant stable (`data-action`). */
  id: string;
  label: string;
  href: string;
}

/** Une alerte a toujours une action. */
export interface Urgency {
  key: string;
  level: "bad" | "warn";
  text: string;
  detail?: string;
  action: UrgentAction;
}

export interface UrgencyInput {
  moduleId: string;
  /** Module terminé ou archivé : plus rien ne presse. */
  closed: boolean;
  today: string;
  /** Échéance de la progression (`trameStatus`). */
  outline: { level: TrameAlertLevel; daysUntilDue: number | null };
  /** Copies rendues et pas encore corrigées ou commentées (`listToCorrect`). */
  toCorrect: readonly {
    assessmentId: string;
    title: string;
    remaining: number;
    nextCopyId: string | null;
    /** Point d'étape sans note : des retours, pas des copies. */
    ungraded: boolean;
  }[];
  /** Séances du module, dans l'ordre. */
  courses: readonly { id: string; session_date: string | null; completion: string | null }[];
}

/** Au-delà de deux semaines, une séance non clôturée n'est plus rappelée (comme sur Aujourd'hui). */
const CLOSE_WINDOW_DAYS = 14;

/** Une séance à plus de 7 jours n'est pas urgente. */
export const SESSION_WINDOW_DAYS = 7;

const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

export function moduleUrgencies(i: UrgencyInput): Urgency[] {
  if (i.closed) return [];
  const base = `/modules/${i.moduleId}`;
  const out: Urgency[] = [];

  if (i.outline.level === "overdue")
    out.push({
      key: "outline",
      level: "bad",
      text: `Progression : échéance dépassée de ${daysLabel(i.outline.daysUntilDue ?? 0)}`,
      action: { id: "u-outline", label: "Envoyer la progression", href: `${base}/outline` },
    });

  for (const c of i.toCorrect) {
    const many = c.remaining > 1;
    out.push({
      key: `correct-${c.assessmentId}`,
      level: "warn",
      text: c.ungraded
        ? `${c.title} : ${c.remaining} retour${many ? "s" : ""} à finir`
        : `${c.title} : ${c.remaining} copie${many ? "s" : ""} à corriger`,
      action: {
        id: "u-correct",
        label: c.ungraded ? `Finir les retours (${c.remaining})` : `Corriger (${c.remaining})`,
        href: `${base}/assessments/${c.assessmentId}/correct${c.nextCopyId ? `?copy=${c.nextCopyId}` : ""}`,
      },
    });
  }

  i.courses.forEach((c, index) => {
    if (c.completion || !c.session_date || c.session_date >= i.today) return;
    if (days(c.session_date, i.today) > CLOSE_WINDOW_DAYS) return;
    out.push({
      key: `close-${c.id}`,
      level: "warn",
      text: `Séance ${index + 1} passée, pas encore clôturée`,
      action: {
        id: "u-close",
        label: `Clôturer la séance ${index + 1}`,
        href: `${base}/courses/${c.id}/close`,
      },
    });
  });
  return out;
}

/** Préparer, commencer ou clôturer la prochaine séance ; `null` si elle est à plus de 7 jours. */
export function soonSessionAction(i: {
  moduleId: string;
  today: string;
  now: string;
  course: {
    id: string;
    session_date: string | null;
    end_time: string | null;
    completion: string | null;
  } | null;
}): UrgentAction | null {
  const date = i.course?.session_date;
  if (!i.course || !date || i.course.completion) return null;
  const left = days(i.today, date);
  if (left < 0 || left > SESSION_WINDOW_DAYS) return null;
  return sessionPrimaryAction({
    moduleId: i.moduleId,
    courseId: i.course.id,
    isToday: left === 0,
    endTime: i.course.end_time,
    now: i.now,
  });
}

/** Bouton plein (le plus urgent) et deux secondaires au plus. */
export function urgentButtons(
  urgencies: readonly Urgency[],
  soon: UrgentAction | null,
  fallback: UrgentAction | null,
): { primary: UrgentAction | null; secondary: UrgentAction[] } {
  const urgent = [...urgencies.map((u) => u.action), ...(soon ? [soon] : [])];
  const [primary = null, ...rest] = urgent.length > 0 ? urgent : fallback ? [fallback] : [];
  return { primary, secondary: rest.slice(0, 2) };
}
