/**
 * Équité entre les réponses à une même question ouverte. Fonctions pures, sans aucun service.
 *
 * Une proposition vient toujours d'une réponse déjà corrigée et très proche. Les notions de
 * l'attendu retrouvées dans une réponse sont un indice affiché, jamais une note.
 */
import { isLetter, LETTERS, type Letter } from "@/lib/assessments/oral-space";
import { coverage, jaccard, wordSet } from "@/lib/text-similarity";

/** Part de mots en commun à partir de laquelle deux réponses sont « très proches ». */
export const NEAR = 0.6;
/** Écart de notions à partir duquel une réponse plus couvrante mais moins bien notée est à comparer. */
export const COVERAGE_MARGIN = 2;

export interface FairAnswer {
  /** Identifiant unique de la réponse. */
  key: string;
  questionId: string;
  name: string;
  text: string;
  expected: string;
  /** Palier choisi (vide : aucun). */
  letter: string;
  points: number | null;
  comment: string;
  /** Réponse validée : seule une réponse validée sert de modèle. */
  validated: boolean;
  /** Libellés des critères rattachés à la question. */
  criteria: string[];
  /** Évaluation d'origine, quand la réponse vient d'un rattrapage ou d'une copie de l'évaluation. */
  source: string | null;
}

export interface PreparedAnswer extends FairAnswer {
  words: ReadonlySet<string>;
  coverage: { found: number; total: number };
}

export function prepareAnswer(answer: FairAnswer): PreparedAnswer {
  return {
    ...answer,
    // Tous les mots, « pas » et « ne » compris : deux réponses contraires ne sont pas proches.
    words: wordSet(answer.text),
    coverage: coverage(answer.expected, answer.text),
  };
}

const near = (a: PreparedAnswer, b: PreparedAnswer) =>
  a.key !== b.key && a.questionId === b.questionId && jaccard(a.words, b.words) >= NEAR;

export interface Proposal {
  letter: Letter;
  points: number | null;
  /** Réponse dont vient la proposition : « Léa Martin » ou « Léa Martin (Étude de cas 2025) ». */
  from: string;
  /** Plusieurs réponses proches ont des paliers différents : à trancher à la main. */
  contested: boolean;
}

/** Palier de la réponse déjà corrigée la plus proche, `null` s'il n'y en a pas d'assez proche. */
export function proposalFor(
  answer: PreparedAnswer,
  all: readonly PreparedAnswer[],
): Proposal | null {
  const models = all
    .filter((o) => o.validated && isLetter(o.letter) && near(answer, o))
    .map((o) => ({ o, score: jaccard(answer.words, o.words) }))
    .sort((x, y) => y.score - x.score || x.o.key.localeCompare(y.o.key));
  const best = models[0]?.o;
  if (!best || !isLetter(best.letter)) return null;
  return {
    letter: best.letter,
    points: best.points,
    from: best.source ? `${best.name} (${best.source})` : best.name,
    contested: models.some((m) => m.o.letter !== best.letter),
  };
}

/** Commentaires déjà écrits pour les mêmes critères et le même palier, les plus repris d'abord. */
export function commentBank(
  answer: FairAnswer,
  letter: string,
  all: readonly FairAnswer[],
  limit = 3,
): string[] {
  if (!isLetter(letter)) return [];
  const counts = new Map<string, number>();
  for (const o of all) {
    const comment = o.comment.trim();
    if (o.key === answer.key || !comment || !o.validated || o.letter !== letter) continue;
    if (!o.criteria.some((c) => answer.criteria.includes(c))) continue;
    counts.set(comment, (counts.get(comment) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "fr"))
    .slice(0, limit)
    .map(([comment]) => comment);
}

export interface FairAlert {
  a: PreparedAnswer;
  b: PreparedAnswer;
  reason: string;
}

/** « À comparer » : réponses très proches aux paliers différents, ou plus couvrante et moins bien notée. */
export function fairnessAlerts(answers: readonly PreparedAnswer[]): FairAlert[] {
  const graded = answers.filter((a) => isLetter(a.letter));
  const out: FairAlert[] = [];
  graded.forEach((a, i) => {
    for (const b of graded.slice(i + 1)) {
      if (a.questionId !== b.questionId || a.letter === b.letter) continue;
      if (near(a, b)) {
        out.push({
          a,
          b,
          reason: `Réponses très proches : ${a.name} a ${a.letter}, ${b.name} a ${b.letter}.`,
        });
        continue;
      }
      const rank = (x: PreparedAnswer) => (LETTERS as readonly string[]).indexOf(x.letter);
      const [high, low] = rank(a) < rank(b) ? [a, b] : [b, a];
      if (low.coverage.found - high.coverage.found >= COVERAGE_MARGIN)
        out.push({
          a: low,
          b: high,
          reason: `${low.name} (${low.letter}) reprend ${low.coverage.found} notions de l’attendu, ${high.name} (${high.letter}) ${high.coverage.found}.`,
        });
    }
  });
  return out;
}

/** « 3 notions de l'attendu sur 5 » ; `null` sans attendu. */
export function coverageLabel(c: { found: number; total: number }): string | null {
  if (c.total === 0) return null;
  return `${c.found} notion${c.found > 1 ? "s" : ""} de l’attendu sur ${c.total}`;
}

/** Nombre de mots d'une réponse. */
export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
