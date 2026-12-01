import "server-only";

import { assessmentKindOf } from "@/lib/assessments/kind";
import { createClient } from "@/lib/supabase/server";

interface AssessmentLike {
  id: string;
  kind?: string | null;
  type?: string | null;
  exam_kind?: string | null;
  title?: string | null;
  is_group_grade: boolean;
}

/**
 * Y a-t-il quelque chose à corriger dans cette copie ? Une copie pas encore rendue n'attend rien de
 * Marie : elle ne compte ni dans les pastilles, ni dans « copies à corriger », ni dans la semaine.
 * - rendu de fichiers et point d'étape : un fichier ou un lien est déposé, par l'étudiant·e ou par
 *   Marie (rendu reçu hors de l'appli) ;
 * - « Autre » : même règle dès qu'un premier rendu est déposé, sinon rien n'est suivi ;
 * - QCM en ligne et questions ouvertes : la copie est envoyée ;
 * - oral, écrit en classe, note de l'école : rien ne se dépose, la copie compte toujours.
 */
export async function loadCopyReceived(
  assessments: readonly AssessmentLike[],
): Promise<(assessmentId: string, ownerId: string) => boolean> {
  if (assessments.length === 0) return () => true;
  const ids = assessments.map((a) => a.id);
  const supabase = await createClient();
  const [items, quizzes] = await Promise.all([
    supabase
      .from("submission_item")
      .select("assessment_id, student_id, group_id")
      .in("assessment_id", ids)
      .is("replaced_at", null),
    supabase.from("quiz").select("id, assessment_id").in("assessment_id", ids),
  ]);
  if (items.error) throw items.error;
  if (quizzes.error) throw quizzes.error;

  const individual = new Set(assessments.filter((a) => !a.is_group_grade).map((a) => a.id));
  const assessmentOfQuiz = new Map(
    quizzes.data.filter((q) => individual.has(q.assessment_id)).map((q) => [q.id, q.assessment_id]),
  );
  const withQuiz = new Set(assessmentOfQuiz.values());
  const submitted = new Set<string>();
  if (assessmentOfQuiz.size > 0) {
    const { data, error } = await supabase
      .from("quiz_attempt")
      .select("quiz_id, student_id")
      .eq("status", "submitted")
      .in("quiz_id", [...assessmentOfQuiz.keys()]);
    if (error) throw error;
    for (const t of data) submitted.add(`${assessmentOfQuiz.get(t.quiz_id)}:${t.student_id}`);
  }

  const deposited = new Set(
    items.data.map((i) => `${i.assessment_id}:${i.student_id ?? i.group_id}`),
  );
  const withDeposit = new Set(items.data.map((i) => i.assessment_id));
  const kinds = new Map(assessments.map((a) => [a.id, assessmentKindOf(a)]));

  return (assessmentId, ownerId) => {
    const key = `${assessmentId}:${ownerId}`;
    if (withQuiz.has(assessmentId)) return submitted.has(key);
    const kind = kinds.get(assessmentId);
    if (kind === "files" || kind === "progress_review") return deposited.has(key);
    if (kind === "other" && withDeposit.has(assessmentId)) return deposited.has(key);
    return true;
  };
}
