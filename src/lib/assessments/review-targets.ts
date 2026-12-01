import "server-only";

import { listModuleAssessments } from "@/lib/assessments/queries";
import { isProgressReview } from "@/lib/assessments/progress-review";
import { createClient } from "@/lib/supabase/server";

/** Évaluations notées du module auxquelles un point d'étape peut se rattacher. */
export async function listReviewTargets(moduleId: string, exceptId?: string) {
  const assessments = await listModuleAssessments(moduleId);
  return assessments
    .filter((a) => a.id !== exceptId && !a.makeup_of_id && !a.is_bonus && !isProgressReview(a))
    .map((a) => ({
      id: a.id,
      title: a.title,
      gradingGridId: a.grading_grid_id,
      isGroup: a.is_group_grade,
    }));
}

/** Personnes ou groupes dont le retour est terminé (ou publié), par point d'étape. */
export async function listDoneReviews(assessmentIds: readonly string[]) {
  const out = new Map<string, Set<string>>();
  if (assessmentIds.length === 0) return out;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("progress_review")
    .select("assessment_id, subject_id")
    .in("assessment_id", [...assessmentIds])
    .eq("state", "done");
  if (error) throw error;
  for (const r of data ?? [])
    out.set(r.assessment_id, (out.get(r.assessment_id) ?? new Set()).add(r.subject_id));

  return out;
}
