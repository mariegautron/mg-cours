/**
 * Ce qu'il y a à faire sur une évaluation, maintenant. Une seule règle pour le bouton plein de sa
 * page et pour l'action de sa ligne dans la liste :
 * préparer le sujet → présenter le sujet → corriger → envoyer les résultats → voir les résultats.
 */
export type AssessmentStage = "prepare" | "present" | "correct" | "send" | "done";

export interface StageInput {
  /** Sujet prêt à être montré (statut « Prête » ou « Fournie »). */
  subjectReady: boolean;
  /** Jour de l'épreuve (AAAA-MM-JJ), et aujourd'hui à Paris. */
  date: string | null;
  today: string;
  /** Copies attendues, et copies traitées (notées, ou absence posée). */
  expected: number;
  handled: number;
  /** Au moins une copie commencée. */
  started: boolean;
  /** Des résultats sont déjà publiés (une note changée ensuite est signalée sur la page). */
  published: boolean;
  /** Point d'étape sans note : des retours, jamais de résultats à envoyer. */
  ungraded: boolean;
}

export function assessmentStage(i: StageInput): AssessmentStage {
  if (i.expected > 0 && i.handled >= i.expected) return i.published || i.ungraded ? "done" : "send";
  const day = i.date?.slice(0, 10) ?? null;
  if (i.started || (day !== null && day < i.today)) return "correct";
  if (!i.subjectReady) return "prepare";
  // Le jour même, on présente encore le sujet ; sans date, l'épreuve peut avoir eu lieu.
  return day === null ? "correct" : "present";
}

export interface StageLinks {
  base: string;
  moduleId: string;
  assessmentId: string;
  /** Page où l'on corrige : copies, oral ou suivi du QCM. */
  correctHref: string;
  kind: "copies" | "oral" | "quiz";
  ungraded: boolean;
  remaining: number;
}

/** Libellé long (bouton), libellé court (ligne de liste) et adresse de l'étape. */
export function stageAction(
  stage: AssessmentStage,
  l: StageLinks,
): { label: string; short: string; href: string; newTab?: boolean } {
  const left = l.remaining > 0 ? ` (${l.remaining})` : "";
  switch (stage) {
    case "prepare":
      return { label: "Préparer le sujet", short: "Préparer", href: `${l.base}/edit` };
    case "present":
      return {
        label: "Présenter le sujet",
        short: "Présenter",
        href: `/present/modules/${l.moduleId}/assessments/${l.assessmentId}`,
        newTab: true,
      };
    case "correct":
      if (l.ungraded) return { label: `Commenter${left}`, short: "Commenter", href: l.correctHref };
      if (l.kind === "oral")
        return { label: "Faire passer l’oral", short: "Faire passer", href: l.correctHref };
      return { label: `Corriger${left}`, short: "Corriger", href: l.correctHref };
    case "send":
      return {
        label: "Envoyer les résultats",
        short: "Envoyer",
        href: `${l.base}/results`,
      };
    case "done":
      return l.ungraded
        ? { label: "Revoir les retours", short: "Revoir", href: l.correctHref }
        : { label: "Voir les résultats", short: "Voir", href: `${l.base}/results` };
  }
}
