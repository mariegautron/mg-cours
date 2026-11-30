"use server";

import { revalidatePath } from "next/cache";

import { buildDraft } from "@/lib/appreciations/draft";
import { listPhrases } from "@/lib/appreciations/queries";
import { getAppreciationBasis } from "@/lib/appreciations/basis-queries";
import { cleanAppreciation } from "@/lib/appreciations/appreciation";
import { isPublishable } from "@/lib/appreciations/publication";
import { listPublicationRows } from "@/lib/appreciations/publication-queries";
import { reviewStatus, type ReviewStatus } from "@/lib/appreciations/review";
import { appreciationStatus } from "@/lib/appreciations/appreciation";
import { moduleStudentAverages } from "@/lib/assessments/queries";
import { frTime } from "@/lib/fr-time";
import { toTwenty } from "@/lib/ynov/notation";
import { failure } from "@/lib/messages";
import { getSchoolRulesForModule } from "@/lib/settings/rules-queries";
import { createClient } from "@/lib/supabase/server";

export interface AppreciationState {
  error?: string;
  savedAt?: string;
  /** Texte validé puis modifié : heure de la modification (il reste validé). */
  modifiedAt?: string | null;
}

async function readRow(moduleId: string, studentId: string) {
  const supabase = await createClient();
  return supabase
    .from("appreciation")
    .select("text, status, reported_text, published_text, modified_after_validation_at")
    .eq("module_id", moduleId)
    .eq("student_id", studentId)
    .maybeSingle();
}

/**
 * Enregistre l'appréciation d'un·e étudiant·e pour un module. Le texte est toujours enregistré,
 * même trop long : seule la copie vers Hyperplanning est bloquée. Modifier un texte validé le garde
 * validé, avec l'heure de la modification : jamais de changement de statut silencieux.
 */
export async function saveAppreciation(
  moduleId: string,
  studentId: string,
  text: string,
): Promise<AppreciationState> {
  const cleaned = cleanAppreciation(text);
  const { data: row, error: readError } = await readRow(moduleId, studentId);
  if (readError) return { error: failure("enregistrer", { kept: true, cause: readError }) };

  const supabase = await createClient();
  let modifiedAt = row?.modified_after_validation_at ?? null;
  if (cleaned === "") {
    // Texte vidé : retiré de l'espace et du suivi ; souvenirs et commentaire privé sont gardés.
    modifiedAt = null;
    if (row) {
      const { error } = await supabase
        .from("appreciation")
        .update({
          text: "",
          status: null,
          validated_at: null,
          modified_after_validation_at: null,
          reported_text: null,
          published_text: null,
          published_at: null,
        })
        .eq("module_id", moduleId)
        .eq("student_id", studentId);
      if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
    }
  } else {
    if (row && row.text !== cleaned && reviewStatus(row) === "validated")
      modifiedAt = new Date().toISOString();
    const { error } = await supabase.from("appreciation").upsert(
      {
        module_id: moduleId,
        student_id: studentId,
        text: cleaned,
        modified_after_validation_at: modifiedAt,
      },
      { onConflict: "module_id,student_id" },
    );
    if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  }
  return { savedAt: frTime(), modifiedAt };
}

/** « Valider » ou « Invalider » le texte enregistré. */
export async function setReviewStatus(
  moduleId: string,
  studentId: string,
  status: Exclude<ReviewStatus, "to_review">,
): Promise<AppreciationState> {
  const { data: row, error: readError } = await readRow(moduleId, studentId);
  if (readError) return { error: failure("enregistrer", { cause: readError }) };
  if (!row?.text.trim()) return { error: "Écris d’abord l’appréciation." };
  if (status === "validated") {
    const { appreciationMax } = await getSchoolRulesForModule(moduleId);
    if (appreciationStatus(row.text, appreciationMax) !== "written")
      return { error: "Raccourcis ou complète le texte avant de le valider." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("appreciation")
    .update({
      status,
      validated_at: status === "validated" ? new Date().toISOString() : null,
      modified_after_validation_at: null,
      ...(status === "validated" ? { is_proposal: false } : {}),
    })
    .eq("module_id", moduleId)
    .eq("student_id", studentId);
  if (error) return { error: failure("enregistrer", { cause: error }) };
  revalidatePath(`/modules/${moduleId}/appreciations`, "layout");
  return {};
}

/** « Tes souvenirs en vrac » et commentaire pour soi : privés, jamais publiés. */
export async function savePrivateNotes(
  moduleId: string,
  studentId: string,
  notes: { memories: string; comment: string },
): Promise<AppreciationState> {
  const memories = notes.memories.trim();
  const comment = notes.comment.trim();
  if (memories.length > 4000) return { error: "Souvenirs : 4000 caractères maximum." };
  if (comment.length > 2000) return { error: "Commentaire : 2000 caractères maximum." };
  const supabase = await createClient();
  const { error } = await supabase.from("appreciation").upsert(
    {
      module_id: moduleId,
      student_id: studentId,
      raw_memories: memories || null,
      private_comment: comment || null,
    },
    { onConflict: "module_id,student_id" },
  );
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  return { savedAt: frTime() };
}

/** Coche ou décoche « Reportée dans Hyperplanning » : mémorise le texte reporté pour repérer les modifications ensuite. */
export async function setReported(
  moduleId: string,
  studentId: string,
  reported: boolean,
): Promise<AppreciationState> {
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("appreciation")
    .select("text")
    .eq("module_id", moduleId)
    .eq("student_id", studentId)
    .maybeSingle();
  if (!row) return { error: "Écris d’abord l’appréciation." };
  const { error } = await supabase
    .from("appreciation")
    .update({ reported_text: reported ? row.text : null })
    .eq("module_id", moduleId)
    .eq("student_id", studentId);
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  revalidatePath(`/modules/${moduleId}/appreciations`);
  return {};
}

/** Propose un brouillon. Ne l'enregistre pas et ne le publie jamais. */
export async function proposeDraft(
  moduleId: string,
  studentId: string,
  memories: string,
  variant: number,
): Promise<{ text: string }> {
  const supabase = await createClient();
  const [{ appreciationMax }, basis, phrases, averages, { data: rows }, { data: student }] =
    await Promise.all([
      getSchoolRulesForModule(moduleId),
      getAppreciationBasis(moduleId, studentId),
      listPhrases(),
      moduleStudentAverages(moduleId),
      supabase.from("appreciation").select("student_id, text").eq("module_id", moduleId),
      supabase.from("student").select("first_name").eq("id", studentId).maybeSingle(),
    ]);
  const lines = averages.find((a) => a.student.id === studentId)?.lines ?? [];
  // Les appréciations des autres : aucune formulation ne doit être reprise telle quelle.
  const others = (rows ?? []).filter((r) => r.student_id !== studentId).map((r) => r.text);
  const text = buildDraft(
    {
      seed: studentId,
      variant: Number.isInteger(variant) && variant >= 0 ? variant : 0,
      ownTags: basis.observations.map((o) => o.tag),
      groupTags: basis.groups.flatMap((g) => g.observations.map((o) => o.tag)),
      hasOral: basis.observations.some((o) => o.oralTitle !== null),
      memories: memories.slice(0, 4000),
      firstName: student?.first_name ?? "",
      criteria: basis.criteria,
      notes: lines.map((l) => ({ title: l.title, value: toTwenty(l.value, l.max) })),
      max: appreciationMax,
    },
    others,
    {
      strength: phrases.strength.map((p) => p.text),
      axis: phrases.axis.map((p) => p.text),
      encouragement: phrases.encouragement.map((p) => p.text),
    },
  );
  return { text };
}

/** Publie dans les espaces le texte actuel de chaque appréciation validée. */
export async function publishAppreciations(moduleId: string): Promise<AppreciationState> {
  const rows = await listPublicationRows(moduleId);
  if (!rows) return { error: "La publication arrive après la mise à jour de la base de données." };
  const supabase = await createClient();
  const now = new Date().toISOString();
  for (const r of rows.filter((x) => isPublishable(x) && x.published_text !== x.text)) {
    const { error } = await supabase
      .from("appreciation")
      .update({ published_text: r.text, published_at: now })
      .eq("module_id", moduleId)
      .eq("student_id", r.student_id);
    if (error) return { error: failure("publier les appréciations", { cause: error }) };
  }
  revalidatePath(`/modules/${moduleId}/appreciations`);
  return {};
}

/** Retire des espaces toutes les appréciations du module ; les textes de travail sont conservés. */
export async function unpublishAppreciations(moduleId: string): Promise<AppreciationState> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("appreciation")
    .update({ published_text: null, published_at: null })
    .eq("module_id", moduleId);
  if (error) return { error: failure("retirer les appréciations", { cause: error }) };
  revalidatePath(`/modules/${moduleId}/appreciations`);
  return {};
}
