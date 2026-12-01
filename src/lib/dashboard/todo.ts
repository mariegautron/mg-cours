/**
 * E20 / US-121 : « À faire » du tableau de bord Aujourd'hui. Fonctions pures : on transforme les
 * données déjà chargées en candidats, puis on garde les trois plus urgents.
 *
 * Doublon D12 : pour un module en cours, « ce qu'il reste à faire » vient d'une seule source,
 * l'étape courante d'Où j'en suis (`lib/ynov/module-steps.ts`). Ici ne s'ajoutent que les tâches qui
 * ne sont pas des étapes : séance à clôturer ou à préparer, évaluation à compléter, et la facture
 * d'un module déjà terminé (archivé, il n'a plus d'étape courante).
 */

import { frDate } from "@/lib/fr-time";
import { isSessionReady } from "@/lib/prep-status";
export const TODO_LIMIT = 3;

export type TodoKind =
  | "to_correct"
  | "session_close"
  | "session_prep"
  | "assessment_prep"
  | "module_step"
  | "invoice_send"
  | "invoice_ready"
  | "payment"
  | "school_topics"
  | "resume";

/** Ordre de départage à urgence égale (le plus pressant d'abord). */
const KIND_ORDER: TodoKind[] = [
  "to_correct",
  "session_close",
  "session_prep",
  "assessment_prep",
  "module_step",
  "invoice_send",
  "invoice_ready",
  "payment",
  "school_topics",
  "resume",
];

export interface TodoItem {
  key: string;
  kind: TodoKind;
  title: string;
  detail: string;
  href: string;
  /** Jours avant l'échéance (négatif = en retard) ; plus petit = plus urgent. */
  urgency: number;
  /** Module concerné (son sigle est affiché en tête de ligne). */
  moduleName?: string;
  /** Verbe de l'action de la ligne : « Clôturer », « Préparer »… (« Ouvrir » par défaut). */
  action?: string;
}

/** Plus urgent d'abord, puis ordre des types, puis titre : le résultat ne dépend pas de l'entrée. */
export function pickTodos(items: TodoItem[], limit = TODO_LIMIT): TodoItem[] {
  return [...items]
    .sort(
      (a, b) =>
        a.urgency - b.urgency ||
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        a.title.localeCompare(b.title, "fr") ||
        a.key.localeCompare(b.key),
    )
    .slice(0, limit);
}

/** Jours entiers de `from` à `to` (AAAA-MM-JJ). */
export function daysBetween(from: string, to: string): number {
  const ms = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

const inDays = (n: number) => (n === 0 ? "aujourd’hui" : n === 1 ? "demain" : `dans ${n} jours`);

export interface TodoSources {
  today: string;
  /**
   * Étape courante d'Où j'en suis, pour chaque module en cours (même calcul que la fiche du module,
   * le bouton « Prochaine étape » et la liste des modules). `urgency` : jours avant l'échéance
   * quand l'étape en a une (progression à envoyer), sinon une valeur par défaut.
   */
  steps?: {
    module: { id: string; name: string };
    key: string;
    badge: string;
    summary: string;
    href: string;
    urgency: number;
  }[];
  /** Séances datées à venir (aujourd'hui compris), avec leur état de préparation. */
  upcomingCourses: {
    id: string;
    title: string;
    position: number;
    session_date: string | null;
    prep_status: string;
    module: { id: string; name: string };
  }[];
  /** Évaluations à venir qui ont encore un manque (rappel à J-7 et J-1). */
  assessments?: {
    id: string;
    title: string;
    date: string;
    moduleId: string;
    moduleName: string;
    missingCount: number;
  }[];
  /** Facture d'un module terminé (archivé : il n'a plus d'étape courante). */
  billing: { module: { id: string; name: string }; kind: "ready" | "toSend" | "toCollect" }[];
  /** Horizon des séances à préparer, en jours. */
  prepHorizonDays?: number;
  /** Séances passées (14 derniers jours) pas encore clôturées, modules en cours seulement. */
  toClose?: {
    id: string;
    position: number;
    session_date: string;
    module: { id: string; name: string };
  }[];
}

const shortDay = (iso: string) =>
  frDate(`${iso}T12:00:00`, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

export function buildTodos(src: TodoSources): TodoItem[] {
  const out: TodoItem[] = [];
  // Séance passée non clôturée : avant tout le reste (urgence négative, la plus ancienne d'abord).
  for (const c of src.toClose ?? []) {
    const d = daysBetween(src.today, c.session_date);
    if (d >= 0 || d < -14) continue;
    out.push({
      key: `close-${c.id}`,
      kind: "session_close",
      title: `Clôturer la séance ${c.position}`,
      detail: `${c.module.name} · ${shortDay(c.session_date)}`,
      href: `/modules/${c.module.id}/courses/${c.id}/close`,
      urgency: -100 + d,
      moduleName: c.module.name,
      action: "Clôturer",
    });
  }
  for (const st of src.steps ?? []) {
    out.push({
      key: `step-${st.key}-${st.module.id}`,
      kind: "module_step",
      title: st.badge,
      detail: st.summary,
      moduleName: st.module.name,
      href: st.href,
      urgency: st.urgency,
    });
  }
  const horizon = src.prepHorizonDays ?? 7;
  for (const c of src.upcomingCourses) {
    if (!c.session_date || isSessionReady(c)) continue;
    const d = daysBetween(src.today, c.session_date);
    if (d < 0 || d > horizon) continue;
    out.push({
      key: `prep-${c.id}`,
      kind: "session_prep",
      title: `Préparer la séance ${c.position}`,
      detail: `${c.module.name} · ${c.title} · ${inDays(d)}`,
      href: `/modules/${c.module.id}/courses/${c.id}#deroule`,
      urgency: d,
      moduleName: c.module.name,
      action: "Préparer",
    });
  }
  for (const a of src.assessments ?? []) {
    const d = daysBetween(src.today, a.date.slice(0, 10));
    if (d < 0 || d > 7 || a.missingCount === 0) continue;
    out.push({
      key: `assessment-${a.id}`,
      kind: "assessment_prep",
      title: `Préparer l’évaluation « ${a.title} »`,
      detail: `${a.moduleName} · ${inDays(d)} · ${a.missingCount} point${a.missingCount > 1 ? "s" : ""} à compléter`,
      href: `/modules/${a.moduleId}/assessments/${a.id}`,
      urgency: d <= 1 ? d - 2 : d,
      moduleName: a.moduleName,
      action: "Compléter",
    });
  }
  for (const b of src.billing) {
    const base = {
      key: `billing-${b.kind}-${b.module.id}`,
      href: `/modules/${b.module.id}/billing`,
      moduleName: b.module.name,
    };
    if (b.kind === "toSend")
      out.push({
        ...base,
        kind: "invoice_send",
        title: `Envoyer la facture de ${b.module.name}`,
        detail: "facture prête",
        urgency: 10,
      });
    else if (b.kind === "ready")
      out.push({
        ...base,
        kind: "invoice_ready",
        title: `Facturer ${b.module.name}`,
        detail: "dépose la facture, puis coche « Envoyée »",
        urgency: 12,
      });
    else
      out.push({
        ...base,
        kind: "payment",
        title: `Suivre le paiement de ${b.module.name}`,
        detail: "facture envoyée",
        urgency: 20,
      });
  }
  return out;
}
