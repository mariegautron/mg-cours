import "server-only";

import { answerState } from "@/lib/assessments/open-review";
import { loadOpenReviewContext, readEntries } from "@/lib/assessments/open-review-server";
import type { FairAnswer } from "@/lib/assessments/open-fairness";
import { answerText } from "@/lib/quiz/answer-text";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Réponses déjà corrigées ailleurs : rattrapage ou évaluation d'origine, et même évaluation d'un
 * module dupliqué. Elles servent de modèles ; rien n'y est écrit.
 */
export async function loadRelatedAnswers(
  supabase: Supabase,
  assessmentId: string,
): Promise<FairAnswer[]> {
  const { data: current, error } = await supabase
    .from("assessment")
    .select("id, makeup_of_id, copied_from_id")
    .eq("id", assessmentId)
    .single();
  if (error) throw error;
  const roots = [
    ...new Set(
      [current.id, current.makeup_of_id, current.copied_from_id].filter(
        (id): id is string => id !== null,
      ),
    ),
  ];
  const list = `(${roots.join(",")})`;
  const { data: related, error: relatedError } = await supabase
    .from("assessment")
    .select("id, title, module:module_id(name, year)")
    .or(`id.in.${list},makeup_of_id.in.${list},copied_from_id.in.${list}`)
    .neq("id", assessmentId);
  if (relatedError) throw relatedError;

  const perAssessment = await Promise.all(
    related.map(async (a): Promise<FairAnswer[]> => {
      const ctx = await loadOpenReviewContext(supabase, a.id);
      if (!ctx) return [];
      const labelOf = new Map(ctx.criteria.map((c) => [c.id, c.label]));
      const source = a.module ? `${a.title}, ${a.module.name} ${a.module.year}` : a.title;
      return ctx.attempts
        .filter((attempt) => attempt.status === "submitted")
        .flatMap((attempt) => {
          const entries = readEntries(attempt.review?.questions);
          return attempt.drawn.flatMap((q, i): FairAnswer[] => {
            const entry = entries[String(i + 1)];
            if (!entry || answerState(entry) !== "validated") return [];
            return [
              {
                key: `${attempt.id}|${i + 1}`,
                questionId: q.question_id,
                name: attempt.name,
                text: answerText(q, i, attempt.answers),
                expected: q.general_feedback,
                letter: entry.letter,
                points: entry.points,
                comment: entry.comment,
                validated: true,
                criteria: (ctx.links[q.question_id] ?? []).flatMap((id) => labelOf.get(id) ?? []),
                source,
              },
            ];
          });
        });
    }),
  );
  return perAssessment.flat();
}
