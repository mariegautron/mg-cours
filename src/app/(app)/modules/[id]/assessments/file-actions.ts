"use server";

import { logFailure } from "@/lib/supabase/result";
import { revalidatePath } from "next/cache";

import { ASSESSMENT_FILES_BUCKET, type AssessmentFile } from "@/lib/assessments/files";
import { parseResourceFiles, upsertFile } from "@/lib/resources/files";
import { createClient } from "@/lib/supabase/server";
import { failure, NOT_FOUND, SESSION_EXPIRED } from "@/lib/messages";

/**
 * Le fichier part directement du navigateur vers Supabase Storage (les fonctions serveur plafonnent
 * les requêtes à quelques Mo). Cette action l'ajoute ensuite à assessment.files ; un fichier du même
 * nom remplace l'ancien.
 */
export async function registerAssessmentFile(
  assessmentId: string,
  file: AssessmentFile,
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: SESSION_EXPIRED };
  if (!file.path.startsWith(`${auth.user.id}/${assessmentId}/`))
    return { error: "Chemin invalide." };

  const storage = supabase.storage.from(ASSESSMENT_FILES_BUCKET);
  const { data: assessment } = await supabase
    .from("assessment")
    .select("files, module_id")
    .eq("id", assessmentId)
    .maybeSingle();
  if (!assessment) {
    await storage.remove([file.path]);
    return { error: NOT_FOUND.assessment };
  }

  const { files, replacedPath } = upsertFile(parseResourceFiles(assessment.files), {
    path: file.path,
    name: file.name.slice(0, 255),
    size: file.size,
    mime: file.mime,
  });
  const { error } = await supabase.from("assessment").update({ files }).eq("id", assessmentId);
  if (error) {
    await storage.remove([file.path]);
    return { error: failure("enregistrer") };
  }
  if (replacedPath) await storage.remove([replacedPath]);

  revalidatePath(`/modules/${assessment.module_id}/assessments/${assessmentId}`);
  return {};
}

export async function deleteAssessmentFile(assessmentId: string, path: string) {
  const supabase = await createClient();
  const { data: assessment } = await supabase
    .from("assessment")
    .select("files, module_id")
    .eq("id", assessmentId)
    .maybeSingle();
  if (!assessment) return;
  const files = parseResourceFiles(assessment.files);
  if (!files.some((f) => f.path === path)) return;

  const { error } = await supabase
    .from("assessment")
    .update({ files: files.filter((f) => f.path !== path) })
    .eq("id", assessmentId);
  if (error) throw error;
  logFailure(
    "Fichier du sujet",
    await supabase.storage.from(ASSESSMENT_FILES_BUCKET).remove([path]),
  );
  revalidatePath(`/modules/${assessment.module_id}/assessments/${assessmentId}`);
}
