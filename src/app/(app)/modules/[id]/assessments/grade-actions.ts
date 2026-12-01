"use server";

import { revalidatePath } from "next/cache";

import { unenrollFromMakeups } from "@/lib/assessments/makeup-queries";

import { parseScale, scaleToPoints } from "@/lib/assessments/score-scale";
import { createClient } from "@/lib/supabase/server";
import {
  individualValueFor,
  isAttendance,
  readMemberOverrides,
  type Attendance,
  type MemberOverride,
} from "@/lib/assessments/attendance";
import { parseCriterionComments, readFeedback } from "@/lib/assessments/feedback";
import { computeTotals, gradingProgress, readScores } from "@/lib/assessments/scoring";
import { mergeGradeContent, parseGradeBase, type GradeContent } from "@/lib/assessments/merge";
import { failure, NOT_FOUND } from "@/lib/messages";

export interface GradeFormState {
  error?: string;
  saved?: boolean;
  /** Copie modifiée dans un autre onglet sur les mêmes champs : rien n'a été écrasé. */
  conflict?: boolean;
  /** Des champs ont changé ailleurs (autre onglet) : conservés ; recharger pour les voir. */
  elsewhere?: boolean;
  /** Nouvelle version de référence de l'onglet après enregistrement. */
  base?: GradeContent;
  /** Présences des membres après enregistrement (référence de l'onglet). */
  memberBase?: Record<string, { attendance: string; justification: string }>;
  /** Présence enregistrée (note individuelle), référence de l'onglet. */
  attendanceBase?: string;
}

async function saveGrade(
  moduleId: string,
  assessmentId: string,
  target: { studentId: string | null; studentGroupId: string | null },
  formData: FormData,
): Promise<GradeFormState> {
  const predefinedCommentIds = formData.getAll("predefinedCommentIds").map(String);
  // Présence d'un·e étudiant·e (note individuelle) ; une note de groupe reste toujours « présent·e ».
  const rawAttendance = formData.get("attendance");
  let attendance: Attendance =
    target.studentId && isAttendance(rawAttendance) ? rawAttendance : "present";
  const attendanceBase = formData.get("attendanceBase");

  const supabase = await createClient();
  const { data: assessment, error: assessmentError } = await supabase
    .from("assessment")
    .select(
      "max_score, auto_validated_criterion_ids, is_bonus, score_scale, grading_grid:grading_grid_id(grid_criterion(id, weight, axis_id, is_bonus))",
    )
    .eq("id", assessmentId)
    .maybeSingle();
  if (assessmentError)
    return { error: failure("enregistrer", { kept: true, cause: assessmentError }) };
  if (!assessment) return { error: NOT_FOUND.assessment };

  const grid = assessment.grading_grid as {
    grid_criterion: { id: string; weight: number; axis_id: string | null; is_bonus: boolean }[];
  } | null;
  const criteria = (grid?.grid_criterion ?? []).map((c) => ({
    id: c.id,
    weight: c.weight,
    axisId: c.axis_id,
    isBonus: c.is_bonus,
  }));

  const text = readFeedback(
    formData,
    criteria.map((c) => c.id),
    [...new Set(criteria.flatMap((c) => (c.axisId ? [c.axisId] : [])))],
  );

  const match = target.studentId
    ? { assessment_id: assessmentId, student_id: target.studentId }
    : { assessment_id: assessmentId, student_group_id: target.studentGroupId };
  // Une lecture en échec n'est pas « pas encore de note » : la fusion entre onglets serait sautée.
  const { data: existing, error: existingError } = await supabase
    .from("grade")
    .select("*")
    .match(match)
    .maybeSingle();
  if (existingError) return { error: failure("enregistrer", { kept: true, cause: existingError }) };
  // Présence : pas touchée dans cet onglet → on garde celle enregistrée (posée ailleurs, peut-être).
  const attendanceChanged = formData.get("attendanceChanged");
  if (
    target.studentId &&
    existing &&
    isAttendance(existing.attendance) &&
    (attendanceChanged === "0" ||
      (attendanceChanged === null && isAttendance(attendanceBase) && attendance === attendanceBase))
  ) {
    attendance = existing.attendance;
  }

  // Deux onglets sur la même copie : seuls les champs modifiés dans CET onglet sont écrits.
  const base = parseGradeBase(formData.get("base"));
  let returnedBase: GradeContent | undefined;
  let elsewhere = false;
  let mergedScores: Record<string, number> | null = null;
  if (base && existing && criteria.length > 0) {
    const mine: GradeContent = {
      scores: readScores(formData.entries(), criteria),
      comments: text.criterionComments,
      strengths: text.strengths,
      progress: text.progress,
      feedback: text.feedback,
    };
    for (const id of assessment.auto_validated_criterion_ids) delete mine.scores[id];
    const current: GradeContent = {
      scores: Object.fromEntries(
        Object.entries((existing.scores ?? {}) as Record<string, unknown>).filter(
          (e): e is [string, number] => typeof e[1] === "number",
        ),
      ),
      comments: parseCriterionComments(existing.criterion_comments),
      strengths: existing.strengths,
      progress: existing.progress,
      feedback: existing.feedback,
    };
    const result = mergeGradeContent(base, mine, current);
    if (result.conflicts.length > 0) {
      return { error: "Cette copie a été modifiée dans un autre onglet.", conflict: true };
    }
    mergedScores = result.merged.scores;
    text.criterionComments = result.merged.comments;
    text.strengths = result.merged.strengths;
    text.progress = result.merged.progress;
    text.feedback = result.merged.feedback;
    elsewhere = result.changedElsewhere.length > 0;
    returnedBase = mergeGradeContent(base, mine, base).merged;
  } else if (criteria.length > 0) {
    returnedBase = {
      scores: readScores(formData.entries(), criteria),
      comments: text.criterionComments,
      strengths: text.strengths,
      progress: text.progress,
      feedback: text.feedback,
    };
    for (const id of assessment.auto_validated_criterion_ids) delete returnedBase.scores[id];
  }

  // Note bonus de certification : le barème transforme le score en note sur 20.
  const bonusBands = assessment.is_bonus ? parseScale(assessment.score_scale) : null;
  let rawScore: number | null | undefined;
  let value: number | null;
  let scores: Record<string, number> = {};
  if (criteria.length > 0) {
    // Total (bonus inclus) ramené au barème puis plafonné à ce barème (`computeTotals`).
    const autoValidatedIds = assessment.auto_validated_criterion_ids;
    scores = mergedScores ?? readScores(formData.entries(), criteria);
    for (const id of autoValidatedIds) delete scores[id];
    // Copie sans aucun critère noté, ou seulement en partie : pas de note (« en cours »), jamais un
    // faux 0 ni une note partielle dans les moyennes. Une absence posée a sa propre règle plus bas.
    value =
      gradingProgress(criteria, scores, autoValidatedIds).state === "complete"
        ? computeTotals(criteria, scores, { autoValidatedIds, maxScore: assessment.max_score })
            .value
        : null;
  } else if (attendance !== "present") {
    value = null;
  } else if (bonusBands) {
    // Note bonus : le serveur calcule la note sur 20 depuis le score saisi, d'après le barème.
    const rawField = formData.get("rawScore");
    const result = scaleToPoints(bonusBands, typeof rawField === "string" ? rawField : null);
    if (result.status === "error") return { error: result.message };
    rawScore = result.status === "ok" ? Number(String(rawField).replace(",", ".")) : null;
    value = result.status === "ok" ? result.points : null;
  } else {
    const raw = formData.get("value");
    const num = typeof raw === "string" && raw !== "" ? Number(raw.replace(",", ".")) : Number.NaN;
    // Champ vide : pas encore de note (par exemple une copie excusée remise en « Présent·e »).
    const empty = typeof raw !== "string" || raw.trim() === "";
    if (!empty && !Number.isFinite(num)) return { error: "Saisis une note valide." };
    const maxScore = assessment.max_score ?? 20;
    if (!empty && (num < 0 || num > maxScore)) {
      return { error: `La note doit être comprise entre 0 et ${maxScore}.` };
    }
    value = empty ? null : num;
  }
  // Absent·e non prévenu·e : 0 automatique ; excusé·e : pas de note (hors moyenne).
  if (target.studentId) value = individualValueFor(attendance, value);

  // Note de groupe : ajustements individuels (absence, pondération justifiée) sans toucher à la note.
  let memberOverrides: ReturnType<typeof readMemberOverrides> | null = null;
  if (target.studentGroupId && formData.get("memberOverrides") === "1") {
    const { data: rows, error: rowsError } = await supabase
      .from("group_member")
      .select("student:student_id(id, first_name, last_name)")
      .eq("student_group_id", target.studentGroupId);
    if (rowsError) return { error: failure("enregistrer", { kept: true, cause: rowsError }) };
    const members = rows
      .map((r) => r.student as { id: string; first_name: string; last_name: string } | null)
      .filter((m) => m !== null)
      .map((m) => ({ id: m.id, name: `${m.first_name} ${m.last_name}` }));
    memberOverrides = readMemberOverrides(formData, members);
    if ("error" in memberOverrides) return { error: memberOverrides.error };
  }

  const row = {
    assessment_id: assessmentId,
    student_id: target.studentId,
    student_group_id: target.studentGroupId,
    value,
    attendance,
    scores,
    feedback: text.feedback,
    strengths: text.strengths,
    progress: text.progress,
    criterion_comments: text.criterionComments,
    predefined_comment_ids: predefinedCommentIds,
    ...(rawScore !== undefined ? { raw_score: rawScore } : {}),
  };

  const saved = existing
    ? await supabase.from("grade").update(row).eq("id", existing.id).select("id").single()
    : await supabase.from("grade").insert(row).select("id").single();
  if (saved.error) return { error: failure("enregistrer", { kept: true, cause: saved.error }) };
  // Plus excusé·e : on retire son inscription au rattrapage (sinon il·elle y reste en silence).
  if (
    target.studentId &&
    existing?.attendance === "absent_excused" &&
    attendance !== "absent_excused"
  ) {
    await unenrollFromMakeups(supabase, assessmentId, target.studentId);
  }

  let memberBaseOut: GradeFormState["memberBase"];
  if (memberOverrides && "overrides" in memberOverrides) {
    const gradeId = saved.data.id;
    // Deux onglets : seules les présences changées dans CET onglet sont écrites ; celles changées
    // ailleurs (autre onglet, écran de l'oral) sont gardées. Même valeur des deux côtés : pas de conflit.
    let memberBaseIn: Record<string, { attendance: string; justification: string }> | null = null;
    try {
      const raw = formData.get("memberBase");
      if (typeof raw === "string" && raw) memberBaseIn = JSON.parse(raw);
    } catch {
      memberBaseIn = null;
    }
    if (memberBaseIn) {
      const { data: currentRows, error: currentError } = await supabase
        .from("group_grade_member")
        .select("student_id, attendance, justification")
        .eq("grade_id", gradeId);
      // Sans les présences enregistrées, celles posées ailleurs seraient écrasées.
      if (currentError)
        return {
          error: `La note est enregistrée, mais pas les présences. ${failure("les enregistrer", { kept: true, cause: currentError })}`,
        };
      const current = new Map(
        currentRows.map((r) => [
          r.student_id,
          { attendance: r.attendance as string, justification: r.justification ?? "" },
        ]),
      );
      const ids = new Set([...Object.keys(memberBaseIn), ...memberOverrides.overrides.keys()]);
      const merged = new Map<string, MemberOverride>();
      const same = (a: { attendance: string; justification: string }, b: typeof a) =>
        a.attendance === b.attendance && (a.justification ?? "") === (b.justification ?? "");
      for (const sid of ids) {
        const def = { attendance: "present", justification: "" };
        const mineO = memberOverrides.overrides.get(sid);
        const mine = mineO
          ? { attendance: mineO.attendance as string, justification: mineO.justification ?? "" }
          : def;
        const base = memberBaseIn[sid] ?? def;
        const cur = current.get(sid) ?? def;
        let result = mine;
        if (same(mine, base)) result = cur;
        else if (!same(cur, base) && !same(cur, mine)) {
          return {
            error:
              "La présence d'un membre a été modifiée sur une autre page : recharge pour voir la version la plus récente avant de la changer ici.",
            conflict: true,
          };
        }
        if (!same(result, def))
          merged.set(sid, {
            attendance: result.attendance as MemberOverride["attendance"],
            factor: 1,
            justification: result.justification || null,
          });
      }
      memberOverrides = { overrides: merged };
    }
    memberBaseOut = Object.fromEntries(
      [...ids0(memberBaseIn, memberOverrides.overrides)].map((sid) => {
        const o =
          memberOverrides && "overrides" in memberOverrides
            ? memberOverrides.overrides.get(sid)
            : undefined;
        return [
          sid,
          { attendance: o?.attendance ?? "present", justification: o?.justification ?? "" },
        ];
      }),
    );
    const { error: clearError } = await supabase
      .from("group_grade_member")
      .delete()
      .eq("grade_id", gradeId);
    if (clearError) return { error: failure("enregistrer", { cause: clearError }) };
    if (memberOverrides.overrides.size > 0) {
      const { error: insertError } = await supabase.from("group_grade_member").insert(
        [...memberOverrides.overrides].map(([studentId, o]) => ({
          grade_id: gradeId,
          student_id: studentId,
          attendance: o.attendance,
          individual_factor: o.factor,
          justification: o.justification,
        })),
      );
      if (insertError) return { error: failure("enregistrer", { cause: insertError }) };
    }
  }

  revalidatePath(`/modules/${moduleId}/assessments/${assessmentId}`);
  revalidatePath(`/modules/${moduleId}`);
  return {
    saved: true,
    base: returnedBase,
    elsewhere,
    memberBase: memberBaseOut,
    attendanceBase: target.studentId ? attendance : undefined,
  };
}

/** Membres connus de l'onglet ou présents dans la saisie. */
function ids0(
  base: Record<string, unknown> | null,
  overrides: ReadonlyMap<string, unknown>,
): Set<string> {
  return new Set([...Object.keys(base ?? {}), ...overrides.keys()]);
}

/**
 * Une cellule de la comparaison d'un critère (US-141) : change les points et le commentaire d'UN
 * critère d'une copie. Tout le reste de la copie est conservé : on rejoue l'enregistrement normal
 * (`saveGrade`) avec le contenu actuel de la copie, pour que la note soit recalculée comme partout.
 */
export async function saveCriterionCell(
  moduleId: string,
  assessmentId: string,
  copy: { kind: "group" | "student"; id: string },
  criterionId: string,
  points: number | null,
  comment: string,
): Promise<GradeFormState> {
  if (points !== null && (!Number.isFinite(points) || points < 0)) {
    return { error: "Les points doivent être un nombre positif." };
  }
  const supabase = await createClient();
  const { data: assessment } = await supabase
    .from("assessment")
    .select("grading_grid:grading_grid_id(grid_criterion(id, axis_id))")
    .eq("id", assessmentId)
    .eq("module_id", moduleId)
    .maybeSingle();
  if (!assessment) return { error: NOT_FOUND.assessment };
  const grid = assessment.grading_grid as {
    grid_criterion: { id: string; axis_id: string | null }[];
  } | null;
  const criteria = grid?.grid_criterion ?? [];
  if (!criteria.some((c) => c.id === criterionId)) return { error: "Ce critère n’existe plus." };

  const target =
    copy.kind === "group"
      ? { studentId: null, studentGroupId: copy.id }
      : { studentId: copy.id, studentGroupId: null };
  const match =
    copy.kind === "group"
      ? { assessment_id: assessmentId, student_group_id: copy.id }
      : { assessment_id: assessmentId, student_id: copy.id };
  const { data: current } = await supabase.from("grade").select("*").match(match).maybeSingle();

  const scores = (current?.scores ?? {}) as Record<string, number>;
  const comments = parseCriterionComments(current?.criterion_comments);
  const form = new FormData();
  for (const c of criteria) {
    const value = c.id === criterionId ? points : (scores[c.id] ?? null);
    if (value !== null && value !== undefined) form.set(`score_${c.id}`, String(value));
    const text = c.id === criterionId ? comment : (comments[c.id] ?? "");
    form.set(`comment_${c.id}`, text);
    if (c.axis_id) form.set(`comment_axis:${c.axis_id}`, comments[`axis:${c.axis_id}`] ?? "");
  }
  form.set("strengths", current?.strengths ?? "");
  form.set("progress", current?.progress ?? "");
  form.set("feedback", current?.feedback ?? "");
  form.set("attendance", current?.attendance ?? "present");
  for (const id of current?.predefined_comment_ids ?? []) form.append("predefinedCommentIds", id);
  return saveGrade(moduleId, assessmentId, target, form);
}

export async function saveGroupGrade(
  moduleId: string,
  assessmentId: string,
  studentGroupId: string,
  _prev: GradeFormState,
  formData: FormData,
): Promise<GradeFormState> {
  return saveGrade(moduleId, assessmentId, { studentId: null, studentGroupId }, formData);
}

export async function saveStudentGrade(
  moduleId: string,
  assessmentId: string,
  studentId: string,
  _prev: GradeFormState,
  formData: FormData,
): Promise<GradeFormState> {
  return saveGrade(moduleId, assessmentId, { studentId, studentGroupId: null }, formData);
}
