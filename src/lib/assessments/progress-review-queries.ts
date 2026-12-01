import "server-only";

import { createClient } from "@/lib/supabase/server";

/** Retours déjà écrits d'un point d'étape, un par groupe ou par personne. */
export async function listProgressReviews(assessmentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("progress_review")
    .select("*")
    .eq("assessment_id", assessmentId);
  if (error) throw error;
  return data;
}
