import "server-only";

import { listToCorrect } from "@/lib/dashboard/overview-queries";
import { createClient } from "@/lib/supabase/server";

export interface WorkCount {
  /** Copies à corriger. */
  copies: number;
  /** Copies à corriger + rattrapages à organiser + séances passées à clôturer. */
  total: number;
}

/** Au-delà de deux semaines, une séance non clôturée n'est plus rappelée (comme sur Aujourd'hui). */
const CLOSE_WINDOW_DAYS = 14;

/** Travail en attente de chaque module de la barre du haut, en requêtes groupées. */
export async function loadWorkCounts(
  moduleIds: readonly string[],
  today: string,
): Promise<Map<string, WorkCount>> {
  if (moduleIds.length === 0) return new Map();
  const ids = [...moduleIds];
  const supabase = await createClient();
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - CLOSE_WINDOW_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const [toCorrect, courses, excused, enrolled] = await Promise.all([
    listToCorrect(Number.POSITIVE_INFINITY),
    supabase
      .from("course")
      .select("module_id")
      .in("module_id", ids)
      .gte("session_date", since)
      .lt("session_date", today)
      .is("completion", null),
    supabase
      .from("grade")
      .select(
        "student_id, assessment_id, assessment:assessment_id!inner(module_id, makeup_of_id, is_group_grade)",
      )
      .eq("attendance", "absent_excused")
      .not("student_id", "is", null)
      .in("assessment.module_id", ids)
      .is("assessment.makeup_of_id", null)
      .eq("assessment.is_group_grade", false),
    supabase
      .from("assessment_student")
      .select("student_id, assessment:assessment_id!inner(module_id, makeup_of_id)")
      .in("assessment.module_id", ids)
      .not("assessment.makeup_of_id", "is", null),
  ]);
  if (courses.error) throw courses.error;
  if (excused.error) throw excused.error;
  if (enrolled.error) throw enrolled.error;

  const counts = new Map(ids.map((id) => [id, { copies: 0, total: 0 }]));
  for (const a of toCorrect) {
    const count = counts.get(a.moduleId);
    if (!count) continue;
    count.copies += a.remaining;
    count.total += a.remaining;
  }
  const addOne = (moduleId: string) => {
    const count = counts.get(moduleId);
    if (count) count.total += 1;
  };
  for (const c of courses.data) addOne(c.module_id);
  // Rattrapage à organiser : absence excusée sans inscription à un rattrapage de cette évaluation.
  const organised = new Set(
    enrolled.data.map((e) => `${e.assessment.makeup_of_id}:${e.student_id}`),
  );
  for (const g of excused.data)
    if (!organised.has(`${g.assessment_id}:${g.student_id}`)) addOne(g.assessment.module_id);
  return counts;
}
