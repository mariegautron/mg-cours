"use server";

import { logFailure } from "@/lib/supabase/result";
import { kindOption } from "@/lib/assessments/kind";
import { SCHOOL_GRADE_TYPE, validateSchoolGrade } from "@/lib/assessments/module-notes";
import { prepareMakeupInAdvance } from "@/app/(app)/modules/[id]/assessments/makeup-action";
import { revalidatePath } from "next/cache";

import { redirect } from "next/navigation";

import { ASSESSMENT_FILES_BUCKET } from "@/lib/assessments/files";
import { examKindForType, kindOf } from "@/lib/assessments/individual";
import { makeupInvariants } from "@/lib/assessments/makeup";
import { readAssessmentForm } from "@/lib/assessments/schema";
import { parseResourceFiles } from "@/lib/resources/files";
import { isProgressReview } from "@/lib/assessments/progress-review";
import { createClient } from "@/lib/supabase/server";
import { coefficientColumns, kindColumns, schoolCoefficientTooHigh } from "@/lib/assessments/rules";
import { failure } from "@/lib/messages";

export interface AssessmentFormState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function flatten(fieldErrors: Record<string, string[] | undefined>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(fieldErrors).filter(([, v]) => v && v.length) as [string, string[]][],
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Critères validés d'office conservés : ceux qui appartiennent à la grille choisie (changer de grille
 * en retire les critères de l'ancienne) et qui ne sont pas des bonus.
 */
async function keepAutoValidated(
  supabase: Supabase,
  gridId: string | null,
  ids: string[],
): Promise<string[]> {
  if (!gridId || ids.length === 0) return [];
  const { data } = await supabase
    .from("grid_criterion")
    .select("id")
    .eq("grading_grid_id", gridId)
    .eq("is_bonus", false)
    .in("id", ids);
  return (data ?? []).map((c) => c.id);
}

/** Vrai si tous les groupes appartiennent au module (la RLS garantit déjà la propriété). */
async function groupsBelongToModule(supabase: Supabase, moduleId: string, groupIds: string[]) {
  const { count } = await supabase
    .from("student_group")
    .select("id", { count: "exact", head: true })
    .eq("module_id", moduleId)
    .in("id", groupIds);
  return count === groupIds.length;
}

/** Vrai si la séance appartient au module (`null` : pas de séance, toujours valide). */
async function courseBelongsToModule(
  supabase: Supabase,
  moduleId: string,
  courseId: string | null,
) {
  if (!courseId) return true;
  const { count } = await supabase
    .from("course")
    .select("id", { count: "exact", head: true })
    .eq("module_id", moduleId)
    .eq("id", courseId);
  return count === 1;
}

/**
 * Point d'étape : rattachement à l'évaluation notée du module qui le prend en compte, et critères
 * de sa grille commentés (`null` : toute la grille). Autre type : colonnes remises à vide.
 */
async function reviewColumns(
  supabase: Awaited<ReturnType<typeof createClient>>,
  moduleId: string,
  formData: FormData,
  type: string | null | undefined,
  selfId: string | null,
): Promise<{
  review_for_id: string | null;
  review_criterion_ids: string[] | null;
  review_graded: boolean;
}> {
  if (!isProgressReview({ type }))
    return { review_for_id: null, review_criterion_ids: null, review_graded: false };
  const forId = String(formData.get("reviewForId") ?? "");
  let reviewFor: string | null = null;
  if (/^[0-9a-f-]{36}$/i.test(forId) && forId !== selfId) {
    const { data } = await supabase
      .from("assessment")
      .select("id")
      .eq("id", forId)
      .eq("module_id", moduleId)
      .maybeSingle();
    reviewFor = data?.id ?? null;
  }
  const picked = formData.getAll("reviewCriterionIds").map(String);
  return {
    review_for_id: reviewFor,
    review_criterion_ids: picked.length ? picked : null,
    review_graded: formData.get("reviewGraded") === "on",
  };
}

/**
 * Oral : sans heure de début saisie, les créneaux partent de l'heure de la séance rattachée (jamais
 * de l'heure actuelle). Une heure déjà saisie n'est jamais écrasée.
 */
async function defaultOralStart(
  supabase: Supabase,
  assessmentId: string,
  type: string | null | undefined,
  courseId: string | null,
) {
  if (!courseId || kindOf(type) !== "oral") return;
  const { data: course } = await supabase
    .from("course")
    .select("start_time")
    .eq("id", courseId)
    .maybeSingle();
  if (!course?.start_time) return;
  logFailure(
    "Heure de début de l'oral",
    await supabase
      .from("assessment")
      .update({ oral_start_time: course.start_time })
      .eq("id", assessmentId)
      .is("oral_start_time", null),
  );
}

const subjectColumns = (d: {
  objective: string | null;
  deliverableMd: string | null;
  evaluatedMd: string | null;
  experienceNote: string | null;
  whereToSubmit: string | null;
  courseId: string | null;
  prepStatus: string;
}) => ({
  objective: d.objective,
  deliverable_md: d.deliverableMd,
  evaluated_md: d.evaluatedMd,
  experience_note: d.experienceNote,
  where_to_submit: d.whereToSubmit,
  course_id: d.courseId,
  prep_status: d.prepStatus as "to_build" | "ready" | "provided",
});

/**
 * Au moins un groupe est exigé seulement quand le module en a : on peut prévoir les évaluations
 * avant l'arrivée des étudiant·es. Les groupes créés ensuite les rejoignent
 * (`attachGroupsToUngroupedAssessments`).
 */
async function groupRequired(supabase: Supabase, moduleId: string, groupIds: string[]) {
  if (groupIds.length > 0) return false;
  const { count } = await supabase
    .from("student_group")
    .select("id", { count: "exact", head: true })
    .eq("module_id", moduleId);
  return (count ?? 0) > 0;
}

export async function createAssessment(
  moduleId: string,
  _prev: AssessmentFormState,
  formData: FormData,
): Promise<AssessmentFormState> {
  const parsed = readAssessmentForm(formData);
  if (!parsed.success) return { fieldErrors: flatten(parsed.error.flatten().fieldErrors) };
  if (schoolCoefficientTooHigh(parsed.data)) {
    return { fieldErrors: { coefficient: ["Le coefficient imposé est entre 0,1 et 20."] } };
  }
  if (parsed.data.kind && kindOption(parsed.data.kind).individualOnly) {
    parsed.data.isGroupGrade = false;
  }

  const groupIds = parsed.data.studentGroupIds;
  const supabase = await createClient();
  if (await groupRequired(supabase, moduleId, groupIds)) {
    return { fieldErrors: { studentGroupIds: ["Choisis au moins un groupe."] } };
  }
  if (!(await groupsBelongToModule(supabase, moduleId, groupIds))) {
    return { fieldErrors: { studentGroupIds: ["Groupe inconnu pour ce module."] } };
  }
  if (!(await courseBelongsToModule(supabase, moduleId, parsed.data.courseId))) {
    return { fieldErrors: { courseId: ["Séance inconnue pour ce module."] } };
  }

  const autoValidated = await keepAutoValidated(
    supabase,
    parsed.data.gradingGridId,
    parsed.data.autoValidatedCriterionIds,
  );

  const review = await reviewColumns(supabase, moduleId, formData, parsed.data.type, null);
  const { data, error } = await supabase
    .from("assessment")
    .insert({
      // Colonnes du point d'étape seulement quand elles servent (base pas encore à jour sinon).
      ...(review.review_for_id || review.review_criterion_ids || review.review_graded
        ? review
        : {}),
      module_id: moduleId,
      title: parsed.data.title,
      subject: parsed.data.subject || null,
      type: parsed.data.type || null,
      exam_kind: examKindForType(parsed.data.type),
      ...coefficientColumns(parsed.data),
      date: await dateFollowingCourse(supabase, parsed.data.courseId, parsed.data.date),
      duration_minutes: parsed.data.durationMinutes,
      grading_grid_id: parsed.data.gradingGridId,
      is_group_grade: parsed.data.isGroupGrade,
      max_score: parsed.data.maxScore,
      auto_validated_criterion_ids: autoValidated,
      ...subjectColumns(parsed.data),
      ...kindColumns(parsed.data),
    })
    .select("id")
    .single();

  if (error || !data) return { error: failure("enregistrer", { kept: true, cause: error }) };

  const { error: groupsError } = groupIds.length
    ? await supabase
        .from("assessment_group")
        .insert(groupIds.map((student_group_id) => ({ assessment_id: data.id, student_group_id })))
    : { error: null };
  if (groupsError) {
    logFailure(
      "Retour en arrière : évaluation",
      await supabase.from("assessment").delete().eq("id", data.id),
    );
    return { error: failure("enregistrer", { kept: true }) };
  }

  // Rattrapage préparé d'avance (US-144, option) : un échec ne bloque pas la création.
  if (formData.get("prepareMakeup") === "on" && !parsed.data.isGroupGrade) {
    await prepareMakeupInAdvance(moduleId, data.id);
  }

  await defaultOralStart(supabase, data.id, parsed.data.type, parsed.data.courseId);
  revalidatePath(`/modules/${moduleId}/assessments`);
  redirect(`/modules/${moduleId}/assessments/${data.id}?enregistre=1`);
}

export async function updateAssessment(
  moduleId: string,
  assessmentId: string,
  _prev: AssessmentFormState,
  formData: FormData,
): Promise<AssessmentFormState> {
  const parsed = readAssessmentForm(formData);
  if (!parsed.success) return { fieldErrors: flatten(parsed.error.flatten().fieldErrors) };
  if (schoolCoefficientTooHigh(parsed.data)) {
    return { fieldErrors: { coefficient: ["Le coefficient imposé est entre 0,1 et 20."] } };
  }
  if (parsed.data.kind && kindOption(parsed.data.kind).individualOnly) {
    parsed.data.isGroupGrade = false;
  }

  const groupIds = parsed.data.studentGroupIds;
  const supabase = await createClient();
  if (await groupRequired(supabase, moduleId, groupIds)) {
    return { fieldErrors: { studentGroupIds: ["Choisis au moins un groupe."] } };
  }
  if (!(await groupsBelongToModule(supabase, moduleId, groupIds))) {
    return { fieldErrors: { studentGroupIds: ["Groupe inconnu pour ce module."] } };
  }
  if (!(await courseBelongsToModule(supabase, moduleId, parsed.data.courseId))) {
    return { fieldErrors: { courseId: ["Séance inconnue pour ce module."] } };
  }

  const autoValidated = await keepAutoValidated(
    supabase,
    parsed.data.gradingGridId,
    parsed.data.autoValidatedCriterionIds,
  );

  // Un rattrapage garde la grille, le coefficient et le barème de l'évaluation d'origine (US-96).
  const { data: makeupRow } = await supabase
    .from("assessment")
    .select("makeup_of_id")
    .eq("id", assessmentId)
    .maybeSingle();
  const { data: origin } = makeupRow?.makeup_of_id
    ? await supabase
        .from("assessment")
        .select("grading_grid_id, coefficient_override, max_score, auto_validated_criterion_ids")
        .eq("id", makeupRow.makeup_of_id)
        .maybeSingle()
    : { data: null };

  const review = await reviewColumns(supabase, moduleId, formData, parsed.data.type, assessmentId);
  const { data: before } = await supabase
    .from("assessment")
    .select("*")
    .eq("id", assessmentId)
    .maybeSingle();
  // Groupe ↔ individuel : impossible une fois des notes saisies (les copies existantes visent des
  // groupes OU des personnes, elles deviendraient incohérentes).
  if (before && before.is_group_grade !== parsed.data.isGroupGrade && !origin) {
    const { count } = await supabase
      .from("grade")
      .select("id", { count: "exact", head: true })
      .eq("assessment_id", assessmentId);
    if ((count ?? 0) > 0) {
      return {
        error:
          "Cette évaluation a déjà des notes : elle ne peut plus passer de groupe à individuelle (ou l’inverse).",
      };
    }
  }
  // Une note bonus reste individuelle (contrainte assessment_makeup_bonus_individual_ck).
  if (before?.is_bonus && parsed.data.isGroupGrade && !origin) {
    return { error: "Une note bonus est individuelle : retire d’abord le bonus." };
  }
  const hadReview = !!before && ("review_for_id" in before || "review_criterion_ids" in before);
  // Reprise d'un autre module : enregistrée une fois par Marie, elle n'est plus « à relire ».
  const reviewed = before && "needs_review" in before ? { needs_review: false } : {};
  const { error } = await supabase
    .from("assessment")
    .update({
      // Seulement les colonnes présentes en base (migrations du point d'étape pas encore passées).
      ...(hadReview
        ? Object.fromEntries(Object.entries(review).filter(([k]) => before && k in before))
        : {}),
      ...reviewed,
      title: parsed.data.title,
      subject: parsed.data.subject || null,
      type: parsed.data.type || null,
      exam_kind: examKindForType(parsed.data.type),
      ...coefficientColumns(parsed.data),
      date: await dateFollowingCourse(supabase, parsed.data.courseId, parsed.data.date),
      duration_minutes: parsed.data.durationMinutes,
      grading_grid_id: parsed.data.gradingGridId,
      is_group_grade: parsed.data.isGroupGrade,
      max_score: parsed.data.maxScore,
      auto_validated_criterion_ids: autoValidated,
      ...subjectColumns(parsed.data),
      ...kindColumns(parsed.data),
      ...(origin ? makeupInvariants(origin) : {}),
    })
    .eq("id", assessmentId);

  if (error) {
    console.error("[évaluation] enregistrement impossible", error);
    return { error: failure("enregistrer l’évaluation", { kept: true }) };
  }

  const { data: current } = await supabase
    .from("assessment_group")
    .select("student_group_id")
    .eq("assessment_id", assessmentId);
  const currentIds = (current ?? []).map((r) => r.student_group_id);
  const added = groupIds.filter((g) => !currentIds.includes(g));
  const removed = currentIds.filter((g) => !groupIds.includes(g));

  if (added.length) {
    const { error: addError } = await supabase
      .from("assessment_group")
      .insert(added.map((student_group_id) => ({ assessment_id: assessmentId, student_group_id })));
    if (addError) return { error: failure("enregistrer", { kept: true, cause: addError }) };
  }
  if (removed.length) {
    // Les notes de groupe des groupes retirés disparaissent (sinon elles compteraient encore) ;
    // les notes individuelles sont conservées.
    const [{ error: removeError }, { error: gradeError }] = await Promise.all([
      supabase
        .from("assessment_group")
        .delete()
        .eq("assessment_id", assessmentId)
        .in("student_group_id", removed),
      supabase
        .from("grade")
        .delete()
        .eq("assessment_id", assessmentId)
        .in("student_group_id", removed),
    ]);
    if (removeError || gradeError) return { error: failure("enregistrer", { kept: true }) };
  }

  await defaultOralStart(supabase, assessmentId, parsed.data.type, parsed.data.courseId);
  revalidatePath(`/modules/${moduleId}/assessments`);
  revalidatePath(`/modules/${moduleId}/assessments/${assessmentId}`);
  redirect(`/modules/${moduleId}/assessments/${assessmentId}?enregistre=1`);
}

export async function deleteAssessment(moduleId: string, assessmentId: string) {
  "use server";
  const supabase = await createClient();
  // Le rattrapage disparaît avec son évaluation d'origine (cascade) : ses fichiers aussi.
  const { data: assessments } = await supabase
    .from("assessment")
    .select("files")
    .or(`id.eq.${assessmentId},makeup_of_id.eq.${assessmentId}`);
  const { error } = await supabase.from("assessment").delete().eq("id", assessmentId);
  // Les fichiers du sujet ne servent plus à rien : on les retire du stockage privé.
  const paths = (assessments ?? []).flatMap((a) => parseResourceFiles(a.files).map((f) => f.path));
  if (error) throw error;
  if (paths.length)
    logFailure(
      "Fichiers du sujet",
      await supabase.storage.from(ASSESSMENT_FILES_BUCKET).remove(paths),
    );
  revalidatePath(`/modules/${moduleId}/assessments`);
  redirect(`/modules/${moduleId}/assessments`);
}

/**
 * Une évaluation rattachée à une séance datée prend la date de la séance (lot 6 du schéma). Sans
 * séance, ou séance sans date : la date saisie. Les évaluations déjà enregistrées ne sont pas
 * corrigées tant qu'on ne les réenregistre pas.
 */
async function dateFollowingCourse(
  supabase: Supabase,
  courseId: string | null,
  date: string | null,
): Promise<string | null> {
  if (!courseId) return date;
  const { data } = await supabase
    .from("course")
    .select("session_date")
    .eq("id", courseId)
    .maybeSingle();
  return data?.session_date ?? date;
}

export interface SchoolGradeState {
  error?: string;
}

/**
 * « Note de l'école » (US-126) : note imposée par l'école (contrôle continu), sans sujet ni grille.
 * Individuelle, pour tous les groupes du module : on saisit ensuite les notes directement.
 */
export async function createSchoolGrade(
  moduleId: string,
  _prev: SchoolGradeState,
  formData: FormData,
): Promise<SchoolGradeState> {
  const check = validateSchoolGrade({
    title: String(formData.get("title") ?? ""),
    coefficient: String(formData.get("coefficient") ?? "1"),
  });
  if (!check.ok) return { error: check.error };

  const supabase = await createClient();
  const { data: groups } = await supabase
    .from("student_group")
    .select("id")
    .eq("module_id", moduleId);
  if (!groups) return { error: failure("enregistrer", { kept: true }) };
  const { data, error } = await supabase
    .from("assessment")
    .insert({
      module_id: moduleId,
      title: check.title,
      type: SCHOOL_GRADE_TYPE,
      kind: "school_grade",
      coefficient_override: check.coefficient,
      is_group_grade: false,
      max_score: 20,
      prep_status: "provided",
    })
    .select("id")
    .single();
  if (error || !data) return { error: failure("enregistrer", { kept: true, cause: error }) };
  const { error: groupsError } = groups.length
    ? await supabase
        .from("assessment_group")
        .insert(groups.map((g) => ({ assessment_id: data.id, student_group_id: g.id })))
    : { error: null };
  if (groupsError) {
    logFailure(
      "Retour en arrière : évaluation",
      await supabase.from("assessment").delete().eq("id", data.id),
    );
    return { error: failure("enregistrer", { kept: true }) };
  }
  revalidatePath(`/modules/${moduleId}/assessments`);
  redirect(`/modules/${moduleId}/assessments/${data.id}`);
}
