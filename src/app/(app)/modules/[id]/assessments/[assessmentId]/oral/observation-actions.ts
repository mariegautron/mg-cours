"use server";

import { revalidatePath } from "next/cache";
import { revalidateModule } from "@/lib/revalidate";
import { z } from "zod";

import { getAssessment } from "@/lib/assessments/queries";
import { failure, NOT_FOUND } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  studentId: z.uuid(),
  note: z.string().trim().max(1000),
  isPrivate: z.boolean(),
});

/**
 * Observation d'une personne pendant l'oral : une seule par évaluation, remplacée à chaque
 * enregistrement. Un texte vidé retire l'observation. Aucune note ici.
 */
export async function saveOralObservation(
  moduleId: string,
  assessmentId: string,
  studentId: string,
  input: { note: string; isPrivate: boolean },
): Promise<{ error?: string }> {
  const parsed = schema.safeParse({ studentId, ...input });
  if (!parsed.success) return { error: "Saisie invalide (1000 caractères maximum)." };
  const { note, isPrivate } = parsed.data;
  const assessment = await getAssessment(assessmentId);
  if (!assessment || assessment.module_id !== moduleId) return { error: NOT_FOUND.assessment };
  if (!assessment.groups.some((g) => g.members.some((m) => m.id === studentId)))
    return { error: NOT_FOUND.student };

  const supabase = await createClient();
  if (!note) {
    const { error } = await supabase
      .from("student_observation")
      .delete()
      .eq("assessment_id", assessmentId)
      .eq("student_id", studentId);
    if (error) return { error: failure("retirer l’observation", { cause: error }) };
  } else {
    const { data: existing, error: readError } = await supabase
      .from("student_observation")
      .select("id")
      .eq("assessment_id", assessmentId)
      .eq("student_id", studentId)
      .maybeSingle();
    if (readError) return { error: failure("enregistrer", { kept: true, cause: readError }) };
    const { error } = existing
      ? await supabase
          .from("student_observation")
          .update({ note, is_private: isPrivate })
          .eq("id", existing.id)
      : await supabase.from("student_observation").insert({
          module_id: moduleId,
          course_id: assessment.course_id,
          assessment_id: assessmentId,
          student_id: studentId,
          tag: "other",
          note,
          is_private: isPrivate,
        });
    if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  }
  revalidateModule(moduleId);
  revalidatePath(`/students/${studentId}`);
  return {};
}
