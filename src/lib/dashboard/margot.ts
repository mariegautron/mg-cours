/** Phrase utile de Margot sur Aujourd'hui, calculée d'après la semaine. Fonctions pures. */

/**
 * Temps moyen retenu pour corriger une copie. L'appli ne mesure pas le temps passé : c'est un
 * ordre de grandeur, toujours affiché avec « environ » ou « ≈ ».
 */
export const MINUTES_PER_COPY = 7;

/** « 50 min », « 1 h », « 1 h 40 » : arrondi aux 5 minutes supérieures. */
export function correctionTime(copies: number): string {
  const minutes = Math.ceil((copies * MINUTES_PER_COPY) / 5) * 5;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")}`;
}

/** Morceau de phrase ; `strong` : mot clé mis en valeur. */
export interface Segment {
  text: string;
  strong?: boolean;
}

export interface MargotInput {
  /** Séances et évaluations de la semaine affichée, encore à venir. */
  sessions: number;
  assessments: number;
  copies: number;
  nextWeek: boolean;
  /** Première chose à faire hors correction. */
  firstTodo: string | null;
}

export function margotSentence(i: MargotInput): Segment[] {
  const load = [
    i.sessions > 0 ? `${i.sessions} séance${i.sessions > 1 ? "s" : ""}` : null,
    i.assessments > 0 ? `${i.assessments} évaluation${i.assessments > 1 ? "s" : ""}` : null,
  ]
    .filter((x) => x !== null)
    .join(" et ");
  const when = i.nextWeek ? "La semaine prochaine" : "Cette semaine";
  const out: Segment[] = load
    ? [
        { text: `${i.sessions + i.assessments >= 4 ? "Grosse semaine" : when} : ` },
        { text: load, strong: true },
        { text: ". " },
      ]
    : [{ text: `${when}, pas de séance. ` }];
  if (i.copies > 0)
    return [
      ...out,
      {
        text: `Commence par ${i.copies > 1 ? `les ${i.copies} copies` : "la copie à corriger"}, environ `,
      },
      { text: correctionTime(i.copies), strong: true },
      { text: "." },
    ];
  if (i.firstTodo)
    return [
      ...out,
      { text: "Commence par : " },
      { text: i.firstTodo, strong: true },
      { text: "." },
    ];
  return [...out, { text: "Tout est à jour." }];
}
