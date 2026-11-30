import "server-only";

import { orThrow } from "@/lib/supabase/result";
import { isOralAssessment } from "@/lib/assessments/oral";
import { lettersFromScores } from "@/lib/assessments/oral-space";
import { sortLevels } from "@/lib/assessments/levels";
import {
  getAssessment,
  getGradesByAssessment,
  listModuleAssessments,
} from "@/lib/assessments/queries";
import { createClient } from "@/lib/supabase/server";
import type { ObservationTag } from "@/lib/notebook/notebook";

export interface CorrectionComment {
  assessmentId: string;
  assessmentTitle: string;
  /** Copie de groupe (commentaires partagés par le groupe) ou individuelle. */
  isGroup: boolean;
  strengths: string | null;
  progress: string | null;
  feedback: string | null;
  /** Mot personnel pour cette personne (copie de groupe). */
  personalNote: string | null;
}

export interface BasisObservation {
  id: string;
  tag: ObservationTag;
  note: string | null;
  createdAt: string;
  courseTitle: string | null;
  sessionDate: string | null;
  /** Oral pendant lequel l’observation a été saisie. */
  oralTitle: string | null;
}

/** Palier obtenu à un critère : en points, et en lettre pour un oral. */
export interface BasisCriterion {
  assessmentId: string;
  label: string;
  points: number;
  max: number;
  letter: string | null;
}

export interface AppreciationBasis {
  comments: CorrectionComment[];
  criteria: BasisCriterion[];
  observations: BasisObservation[];
  /** Tous les groupes de la personne dans le module, avec les observations faites sur chacun. */
  groups: { id: string; name: string; observations: BasisObservation[] }[];
}

type ObservationRow = {
  id: string;
  tag: ObservationTag;
  note: string | null;
  created_at: string;
  course: { title: string; session_date: string | null } | null;
  assessment?: { title: string } | null;
};

const toBasisObservation = (o: ObservationRow): BasisObservation => ({
  id: o.id,
  tag: o.tag,
  note: o.note,
  createdAt: o.created_at,
  courseTitle: o.course?.title ?? null,
  sessionDate: o.course?.session_date ?? null,
  oralTitle: o.assessment?.title ?? null,
});

/** Groupes de la personne dans le module (il peut y en avoir plusieurs) et leurs observations. */
async function groupBasis(
  moduleId: string,
  studentId: string,
): Promise<AppreciationBasis["groups"]> {
  const supabase = await createClient();
  const { data: memberships, error } = await supabase
    .from("group_member")
    .select("student_group:student_group_id!inner(id, name, module_id)")
    .eq("student_id", studentId)
    .eq("student_group.module_id", moduleId);
  if (error) throw error;
  const groups = memberships.map((m) => m.student_group);
  if (groups.length === 0) return [];
  const { data: rows, error: rowsError } = await supabase
    .from("group_observation")
    .select("id, tag, note, created_at, student_group_id, course:course_id(title, session_date)")
    .in(
      "student_group_id",
      groups.map((g) => g.id),
    )
    .eq("is_private", false)
    .order("created_at", { ascending: true });
  if (rowsError) throw rowsError;
  return groups
    .map((g) => ({
      id: g.id,
      name: g.name,
      observations: rows.filter((r) => r.student_group_id === g.id).map(toBasisObservation),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
}

/** Palier obtenu à chaque critère des copies de la personne et de ses groupes. */
async function criteriaBasis(
  moduleId: string,
  studentId: string,
  groupIds: readonly string[],
): Promise<BasisCriterion[]> {
  const assessments = (await listModuleAssessments(moduleId)).filter((a) => a.gradeCount > 0);
  const perAssessment = await Promise.all(
    assessments.map(async (a) => {
      const [detail, grades] = await Promise.all([
        getAssessment(a.id),
        getGradesByAssessment(a.id),
      ]);
      const criteria = (detail?.grading_grid?.criteria ?? []).map((c) => ({
        id: c.id,
        label: c.label,
        weight: c.weight,
        axisId: c.axis_id,
        isBonus: c.is_bonus,
        levels: sortLevels(c.levels),
      }));
      const grade = grades.find(
        (g) =>
          g.value !== null &&
          (g.student_id === studentId ||
            (g.student_group_id !== null && groupIds.includes(g.student_group_id))),
      );
      if (!grade || typeof grade.scores !== "object" || !grade.scores) return [];
      const scores = grade.scores as Record<string, unknown>;
      const letters = isOralAssessment(a) ? lettersFromScores(criteria, scores) : {};
      return criteria.flatMap((c): BasisCriterion[] => {
        const points = scores[c.id];
        return typeof points === "number" && !c.isBonus
          ? [
              {
                assessmentId: a.id,
                label: c.label,
                points,
                max: c.weight,
                letter: letters[c.id] ?? null,
              },
            ]
          : [];
      });
    }),
  );
  return perAssessment.flat();
}

const clean = (v: string | null | undefined) => v?.trim() || null;

/** Commentaires de correction (copie individuelle et copie de groupe) et observations d'une personne dans un module. */
export async function getAppreciationBasis(
  moduleId: string,
  studentId: string,
): Promise<AppreciationBasis> {
  const supabase = await createClient();
  const [{ data: own }, { data: viaGroup }, { data: obs }, groups] = await Promise.all([
    supabase
      .from("grade")
      .select("strengths, progress, feedback, assessment:assessment_id!inner(id, title, module_id)")
      .eq("student_id", studentId)
      .eq("assessment.module_id", moduleId),
    supabase
      .from("group_grade_member")
      .select(
        "justification, grade:grade_id!inner(strengths, progress, feedback, assessment:assessment_id!inner(id, title, module_id))",
      )
      .eq("student_id", studentId)
      .eq("grade.assessment.module_id", moduleId),
    supabase
      .from("student_observation")
      .select(
        "id, tag, note, created_at, course:course_id(title, session_date), assessment:assessment_id(title)",
      )
      .eq("module_id", moduleId)
      .eq("student_id", studentId)
      .eq("is_private", false)
      .order("created_at", { ascending: true }),
    groupBasis(moduleId, studentId),
  ]);

  type A = { id: string; title: string } | null;
  const comments: CorrectionComment[] = [];
  for (const r of (own ?? []) as unknown as {
    strengths: string | null;
    progress: string | null;
    feedback: string | null;
    assessment: A;
  }[]) {
    if (!r.assessment) continue;
    comments.push({
      assessmentId: r.assessment.id,
      assessmentTitle: r.assessment.title,
      isGroup: false,
      strengths: clean(r.strengths),
      progress: clean(r.progress),
      feedback: clean(r.feedback),
      personalNote: null,
    });
  }
  for (const r of (viaGroup ?? []) as unknown as {
    justification: string | null;
    grade: {
      strengths: string | null;
      progress: string | null;
      feedback: string | null;
      assessment: A;
    } | null;
  }[]) {
    if (!r.grade?.assessment) continue;
    comments.push({
      assessmentId: r.grade.assessment.id,
      assessmentTitle: r.grade.assessment.title,
      isGroup: true,
      strengths: clean(r.grade.strengths),
      progress: clean(r.grade.progress),
      feedback: clean(r.grade.feedback),
      personalNote: clean(r.justification),
    });
  }

  // Copies de groupe : tous les membres en ont les commentaires (« même bateau »), pas seulement
  // ceux qui ont une ligne de présence particulière (group_grade_member).
  const groupIds = groups.map((g) => g.id);
  if (groupIds.length) {
    const { data: groupGrades } = orThrow(
      await supabase
        .from("grade")
        .select(
          "strengths, progress, feedback, assessment:assessment_id!inner(id, title, module_id)",
        )
        .in("student_group_id", groupIds)
        .eq("assessment.module_id", moduleId),
    );
    for (const r of (groupGrades ?? []) as unknown as {
      strengths: string | null;
      progress: string | null;
      feedback: string | null;
      assessment: A;
    }[]) {
      if (!r.assessment) continue;
      if (comments.some((c) => c.isGroup && c.assessmentId === r.assessment!.id)) continue;
      comments.push({
        assessmentId: r.assessment.id,
        assessmentTitle: r.assessment.title,
        isGroup: true,
        strengths: clean(r.strengths),
        progress: clean(r.progress),
        feedback: clean(r.feedback),
        personalNote: null,
      });
    }
  }

  return {
    groups,
    criteria: await criteriaBasis(moduleId, studentId, groupIds),
    comments: comments
      .filter((c) => c.strengths || c.progress || c.feedback || c.personalNote)
      .sort((a, b) => a.assessmentTitle.localeCompare(b.assessmentTitle, "fr")),
    observations: ((obs ?? []) as unknown as ObservationRow[]).map(toBasisObservation),
  };
}
