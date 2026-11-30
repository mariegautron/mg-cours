"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { observationAddedMessage } from "@/lib/notebook/live";
import {
  readClosureForm,
  readGroupObservationForm,
  readObservationForm,
} from "@/lib/notebook/notebook";
import { applyCarryOver, undoCarryOver } from "@/lib/present/carry-over-server";
import { parseKeyList } from "@/lib/present/carry-over";
import { appendDatedNote } from "@/lib/present/presenter";
import { createClient } from "@/lib/supabase/server";
import { failure, NOT_FOUND } from "@/lib/messages";

export interface NotebookState {
  error?: string;
  /** Message de confirmation (zone `role=status`). */
  message?: string;
  /** Change à chaque enregistrement réussi (réinitialise le formulaire côté client). */
  savedAt?: number;
  /** Observation qui vient d'être créée (pour « Annuler »). */
  observationId?: string;
}

function refresh(moduleId: string, courseId: string) {
  revalidatePath(`/modules/${moduleId}/courses/${courseId}/notebook`);
  revalidatePath(`/modules/${moduleId}`);
}

async function courseBelongsToModule(moduleId: string, courseId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("course")
    .select("id")
    .eq("id", courseId)
    .eq("module_id", moduleId)
    .maybeSingle();
  return !!data;
}

/** Observation courte sur un·e étudiant·e d'un groupe du module, rattachée à la séance. */
export async function addObservation(
  moduleId: string,
  courseId: string,
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  const parsed = readObservationForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const { studentId, tag, note, isPrivate } = parsed.data;

  if (!(await courseBelongsToModule(moduleId, courseId))) return { error: NOT_FOUND.course };

  const supabase = await createClient();
  const { data: membership } = await supabase
    .from("group_member")
    .select("student:student_id(first_name, last_name), student_group!inner(module_id)")
    .eq("student_id", studentId)
    .eq("student_group.module_id", moduleId)
    .limit(1)
    .maybeSingle();
  const student = (
    membership as unknown as {
      student: { first_name: string; last_name: string } | null;
    } | null
  )?.student;
  if (!student) return { error: "Cet·te étudiant·e n’appartient à aucun groupe du module." };

  const { data: created, error } = await supabase
    .from("student_observation")
    .insert({
      module_id: moduleId,
      course_id: courseId,
      student_id: studentId,
      tag,
      note,
      is_private: isPrivate,
    })
    .select("id")
    .single();
  if (error || !created) return { error: failure("enregistrer", { cause: error }) };

  refresh(moduleId, courseId);
  revalidatePath(`/students/${studentId}`);
  return {
    message: observationAddedMessage(`${student.first_name} ${student.last_name}`, tag),
    savedAt: Date.now(),
    observationId: created.id,
  };
}

/** Corrige une observation : personne, étiquette, texte. */
export async function updateObservation(
  observationId: string,
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  const parsed = readObservationForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const { studentId, tag, note, isPrivate } = parsed.data;
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("student_observation")
    .select("student_id, module_id, course_id")
    .eq("id", observationId)
    .maybeSingle();
  if (!before) return { error: "Cette observation n’existe plus." };
  const { error } = await supabase
    .from("student_observation")
    .update({ student_id: studentId, tag, note, is_private: isPrivate })
    .eq("id", observationId);
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  if (before.course_id) refresh(before.module_id, before.course_id);
  revalidatePath(`/students/${before.student_id}`);
  revalidatePath(`/students/${studentId}`);
  return { message: "Observation corrigée.", savedAt: Date.now() };
}

/** Supprime une observation depuis la fiche étudiant·e ou la vue privée (annulation comprise). */
export async function deleteObservationById(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("student_observation")
    .delete()
    .eq("id", id)
    .select("student_id, module_id, course_id")
    .maybeSingle();
  if (!data) return;
  if (data.course_id) refresh(data.module_id, data.course_id);
  revalidatePath(`/students/${data.student_id}`);
}

export async function deleteObservation(moduleId: string, courseId: string, id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("student_observation")
    .delete()
    .eq("id", id)
    .eq("course_id", courseId)
    .select("student_id")
    .maybeSingle();
  refresh(moduleId, courseId);
  if (data) revalidatePath(`/students/${data.student_id}`);
}

/** Titres des éléments de la clôture (clé → titre), pour les garder avec le report. */
function parseTitles(raw: FormDataEntryValue | null): Map<string, string> {
  try {
    const v = JSON.parse(String(raw ?? "{}")) as Record<string, unknown>;
    return new Map(
      Object.entries(v).flatMap(([k, t]) =>
        typeof t === "string" ? [[k, t.slice(0, 300)] as [string, string]] : [],
      ),
    );
  } catch {
    return new Map();
  }
}

/** Annule le report d'une séance clôturée (bouton de l'écran de fin de séance). */
export async function undoCarryOverAction(moduleId: string, courseId: string): Promise<void> {
  if (!(await courseBelongsToModule(moduleId, courseId))) return;
  const supabase = await createClient();
  await undoCarryOver(supabase, courseId);
  revalidatePath(`/modules/${moduleId}`, "layout");
  redirect(`/modules/${moduleId}/courses/${courseId}/closed`);
}

/** Clôture de séance : statut, points non traités, consignes, retour d'expérience privé. */
export async function saveCourseClosure(
  moduleId: string,
  courseId: string,
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  const parsed = readClosureForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const { completion, notCovered, nextTime, retroNote } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course")
    .update({
      completion,
      not_covered: notCovered,
      next_time: nextTime,
      retro_note: retroNote,
    })
    .eq("id", courseId)
    .eq("module_id", moduleId)
    .select("id")
    .maybeSingle();
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  if (!data) return { error: NOT_FOUND.course };

  // Report : chaque fiche « à reporter » passe dans la séance suivante (au mieux, sans bloquer).
  const titles = parseTitles(formData.get("itemTitles"));
  const pick = (keys: string[]) => keys.map((key) => ({ key, title: titles.get(key) ?? key }));
  await applyCarryOver(
    supabase,
    moduleId,
    courseId,
    pick(parseKeyList(formData.get("carryKeys"))),
    pick(parseKeyList(formData.get("skipKeys"))),
  );

  refresh(moduleId, courseId);
  revalidatePath(`/modules/${moduleId}/courses`, "layout");
  // Écran de fin de séance (US-137) : récapitulatif, PDF du cours, consigne pour la prochaine fois.
  redirect(`/modules/${moduleId}/courses/${courseId}/closed`);
}

/** Consigne pour la prochaine fois, éditée depuis l'écran de fin de séance (US-137). */
export async function saveNextTime(
  moduleId: string,
  courseId: string,
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  const value = String(formData.get("nextTime") ?? "").trim();
  if (value.length > 4000) return { error: "4000 caractères maximum." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course")
    .update({ next_time: value || null })
    .eq("id", courseId)
    .eq("module_id", moduleId)
    .select("id")
    .maybeSingle();
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  if (!data) return { error: NOT_FOUND.course };
  refresh(moduleId, courseId);
  revalidatePath(`/modules/${moduleId}/courses/${courseId}/closed`);
  return { message: "Consigne enregistrée.", savedAt: Date.now() };
}

export interface SessionNoteState extends NotebookState {
  /** Notes de séance après enregistrement (texte complet, une ligne datée par note). */
  notes?: string;
}

/**
 * Note de séance datée, écrite depuis la vue présentatrice (US-134). Pas de table dédiée : la note
 * s'ajoute, avec sa date, au retour d'expérience privé de la séance (`course.retro_note`), qu'on
 * retrouve dans la clôture du carnet. Jamais projetée.
 */
export async function addSessionNote(
  moduleId: string,
  courseId: string,
  _prev: SessionNoteState,
  formData: FormData,
): Promise<SessionNoteState> {
  const note = String(formData.get("note") ?? "");
  if (!note.trim()) return { error: "Écris une note avant de l’enregistrer." };

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("course")
    .select("retro_note")
    .eq("id", courseId)
    .eq("module_id", moduleId)
    .maybeSingle();
  if (!course) return { error: NOT_FOUND.course };

  const next = appendDatedNote(course.retro_note, note);
  if (!next)
    return { error: "Cette note ferait dépasser les 4000 caractères des notes de la séance." };

  const { error } = await supabase
    .from("course")
    .update({ retro_note: next })
    .eq("id", courseId)
    .eq("module_id", moduleId);
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };

  refresh(moduleId, courseId);
  return { message: "Note enregistrée.", notes: next, savedAt: Date.now() };
}

/** Observation sur un groupe entier : enregistrée une fois sur le groupe, visible dans la base de chaque membre. */
export async function addGroupObservation(
  moduleId: string,
  courseId: string,
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  const parsed = readGroupObservationForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const { groupId, tag, note, isPrivate } = parsed.data;
  if (!(await courseBelongsToModule(moduleId, courseId))) return { error: NOT_FOUND.course };

  const supabase = await createClient();
  const { data: group } = await supabase
    .from("student_group")
    .select("name")
    .eq("id", groupId)
    .eq("module_id", moduleId)
    .maybeSingle();
  if (!group) return { error: "Ce groupe n’appartient pas au module." };

  const { data: created, error } = await supabase
    .from("group_observation")
    .insert({
      module_id: moduleId,
      course_id: courseId,
      student_group_id: groupId,
      tag,
      note,
      is_private: isPrivate,
    })
    .select("id")
    .single();
  if (error || !created) return { error: failure("enregistrer", { cause: error }) };

  refresh(moduleId, courseId);
  revalidatePath(`/modules/${moduleId}/groups/${groupId}`);
  return {
    message: `Observation ajoutée pour le groupe ${group.name}.`,
    savedAt: Date.now(),
    observationId: created.id,
  };
}

export async function updateGroupObservation(
  observationId: string,
  _prev: NotebookState,
  formData: FormData,
): Promise<NotebookState> {
  const parsed = readGroupObservationForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const { groupId, tag, note, isPrivate } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_observation")
    .update({ student_group_id: groupId, tag, note, is_private: isPrivate })
    .eq("id", observationId)
    .select("module_id, course_id")
    .maybeSingle();
  if (error) return { error: failure("enregistrer", { kept: true, cause: error }) };
  if (!data) return { error: "Cette observation n’existe plus." };
  if (data.course_id) refresh(data.module_id, data.course_id);
  revalidatePath(`/modules/${data.module_id}/groups/${groupId}`);
  return { message: "Observation corrigée.", savedAt: Date.now() };
}

export async function deleteGroupObservationById(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("group_observation")
    .delete()
    .eq("id", id)
    .select("module_id, course_id, student_group_id")
    .maybeSingle();
  if (!data) return;
  if (data.course_id) refresh(data.module_id, data.course_id);
  revalidatePath(`/modules/${data.module_id}/groups/${data.student_group_id}`);
}
