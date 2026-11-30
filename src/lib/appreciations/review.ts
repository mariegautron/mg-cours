/** Relecture des appréciations : statut et filtre. Fonctions pures. */
export const REVIEW_STATUSES = ["to_review", "validated", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  to_review: "À relire",
  validated: "Validée",
  rejected: "Invalidée",
};

export const REVIEW_FILTER_LABELS: Record<ReviewStatus | "all", string> = {
  all: "Toutes",
  to_review: "À relire",
  validated: "Validées",
  rejected: "Invalidées",
};

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return REVIEW_STATUSES.some((s) => s === value);
}

/**
 * Statut d'une appréciation. Sans statut enregistré (texte d'avant ce suivi) : validée si elle a
 * déjà été reportée ou publiée, sinon à relire.
 */
export function reviewStatus(
  row:
    | {
        status: string | null;
        text: string;
        reported_text: string | null;
        published_text: string | null;
      }
    | undefined,
): ReviewStatus {
  if (!row || !row.text.trim()) return "to_review";
  if (isReviewStatus(row.status)) return row.status;
  return row.reported_text !== null || row.published_text !== null ? "validated" : "to_review";
}

/** « 2 personnes ne sont pas validées : X, Y. » */
export function notValidatedMessage(people: readonly { name: string }[]): string {
  const n = people.length;
  return `${n} personne${n > 1 ? "s ne sont pas validées" : " n’est pas validée"} : ${people.map((p) => p.name).join(", ")}.`;
}
