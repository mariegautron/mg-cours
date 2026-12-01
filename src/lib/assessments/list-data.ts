import "server-only";

import { examKindOf } from "@/lib/assessments/exam-kind";
import { kindOption } from "@/lib/assessments/kind";
import { makeupEnrolled } from "@/lib/assessments/makeup-queries";
import { isOralAssessment } from "@/lib/assessments/oral";
import {
  assessmentStage,
  stageAction,
  type AssessmentStage,
} from "@/lib/assessments/primary-action";
import { isProgressReview, isUngradedReview } from "@/lib/assessments/progress-review";
import { listModuleAssessments, type AssessmentWithMeta } from "@/lib/assessments/queries";
import { loadCopyReceived } from "@/lib/assessments/received-copies";
import { listDoneReviews } from "@/lib/assessments/review-targets";
import { canPresent } from "@/lib/assessments/subject";
import { todayInParis } from "@/lib/modules/next-session";
import type { getModuleCourses } from "@/lib/modules/queries";
import { listModuleGroups } from "@/lib/students/queries";
import { createClient } from "@/lib/supabase/server";
import { appliedCoefficient, type GradingRules } from "@/lib/ynov/notation";

export interface AssessmentRow {
  id: string;
  title: string;
  /** « Séance 3 · lun. 17 nov. », « Rattrapage · Léa Martin », « Point d'étape · sans note »… */
  detail: string;
  type: string;
  coefficient: string;
  subject: { state: "ready" | "published" | "todo"; label: string };
  needsReview: boolean;
  expected: number;
  handled: number;
  /** Copies rendues et pas encore traitées. */
  waiting: number;
  ungraded: boolean;
  stage: AssessmentStage;
  action: { label: string; href: string; newTab: boolean };
}

const dayLabel = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Paris",
  });

/** Résultats publiés (liens actifs) par évaluation. */
async function publishedIds(ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("result_link")
    .select("assessment_id")
    .in("assessment_id", [...ids])
    .is("revoked_at", null);
  if (error) throw error;
  return new Set(data.map((r) => r.assessment_id));
}

export interface AssessmentListData {
  assessments: AssessmentWithMeta[];
  groups: Awaited<ReturnType<typeof listModuleGroups>>;
  rows: AssessmentRow[];
  /** Évaluations notées (hors points d'étape et rattrapages) dont les résultats sont publiés. */
  published: number;
  /** Copies rendues qui restent à corriger, et total avec les copies traitées. */
  toCorrect: { remaining: number; total: number };
}

/** Lignes de la liste des évaluations d'un module, par date puis par titre ; rattrapages à la fin. */
export async function loadAssessmentList(
  moduleId: string,
  courses: Awaited<ReturnType<typeof getModuleCourses>>,
  rules: GradingRules,
): Promise<AssessmentListData> {
  const [assessments, groups] = await Promise.all([
    listModuleAssessments(moduleId),
    listModuleGroups(moduleId),
  ]);
  const ids = assessments.map((a) => a.id);
  const byId = new Map(assessments.map((a) => [a.id, a]));
  const [enrolled, published, reviewsDone, isReceived] = await Promise.all([
    makeupEnrolled(assessments.filter((a) => a.makeup_of_id).map((a) => a.id)),
    publishedIds(ids),
    listDoneReviews(assessments.filter((a) => isProgressReview(a)).map((a) => a.id)),
    // Un rattrapage a le type de l'évaluation qu'il rattrape.
    loadCopyReceived(
      assessments.map((a) => {
        const source = byId.get(a.makeup_of_id ?? "") ?? a;
        return {
          id: a.id,
          kind: source.kind,
          type: source.type,
          exam_kind: source.exam_kind,
          title: source.title,
          is_group_grade: a.is_group_grade,
        };
      }),
    ),
  ]);
  const today = todayInParis();
  const titleOf = new Map(assessments.map((a) => [a.id, a.title]));
  const courseOf = new Map(courses.map((c, i) => [c.id, { number: i + 1, date: c.session_date }]));

  const targetsOf = (a: AssessmentWithMeta): string[] => {
    if (a.makeup_of_id) return (enrolled.get(a.id) ?? []).map((s) => s.id);
    if (a.is_group_grade) return a.groups.map((g) => g.id);
    const targeted = groups.filter((g) => a.groups.some((x) => x.id === g.id));
    return [...new Set(targeted.flatMap((g) => g.members.map((m) => m.id)))];
  };

  const toRow = (a: AssessmentWithMeta): AssessmentRow => {
    const ungraded = isUngradedReview(a);
    const course = a.course_id ? courseOf.get(a.course_id) : undefined;
    const date = a.date ?? course?.date ?? null;
    const targets = targetsOf(a);
    const handledIds = ungraded
      ? (reviewsDone.get(a.id) ?? new Set<string>())
      : new Set(a.handledIds);
    const unhandled = targets.filter((id) => !handledIds.has(id));
    const handled = targets.length - unhandled.length;
    const waiting = unhandled.filter((id) => isReceived(a.id, id)).length;
    const oral = isOralAssessment(a);
    const base = `/modules/${moduleId}/assessments/${a.id}`;
    const stage = assessmentStage({
      subjectReady: canPresent(a.prep_status),
      date,
      today,
      expected: targets.length,
      handled,
      started: handled > 0 || a.inProgressCount > 0,
      published: published.has(a.id),
      ungraded,
    });
    const action = stageAction(stage, {
      base,
      moduleId,
      assessmentId: a.id,
      correctHref: oral ? `${base}/oral` : `${base}/correct`,
      kind: oral ? "oral" : examKindOf(a) === "qcm" ? "quiz" : "copies",
      ungraded,
      remaining: waiting,
    });
    const people = (enrolled.get(a.id) ?? []).map((s) => s.name).join(", ");
    const reviewed = a.review_for_id ? titleOf.get(a.review_for_id) : undefined;
    return {
      id: a.id,
      title: a.title,
      detail: [
        a.makeup_of_id ? `Rattrapage · ${people || "personne d’inscrit"}` : null,
        ungraded ? `Point d’étape · sans note${reviewed ? ` · pour ${reviewed}` : ""}` : null,
        course ? `Séance ${course.number}` : null,
        date ? dayLabel(date) : a.makeup_of_id ? null : "sans date",
      ]
        .filter(Boolean)
        .join(" · "),
      type: [
        a.is_group_grade ? "Groupe" : "Individuelle",
        a.kind ? kindOption(a.kind).label : a.type,
        a.is_bonus ? "bonus certification" : null,
      ]
        .filter(Boolean)
        .join(" · "),
      coefficient: ungraded
        ? "–"
        : appliedCoefficient(a.is_group_grade, a.coefficient_override, rules).toLocaleString(
            "fr-FR",
          ),
      subject:
        a.prep_status === "provided"
          ? { state: "published", label: "Fourni" }
          : a.prep_status === "ready"
            ? { state: "ready", label: "Prêt" }
            : { state: "todo", label: "À compléter" },
      needsReview: a.needs_review,
      expected: targets.length,
      handled,
      waiting,
      ungraded,
      stage,
      action: { label: action.short, href: action.href, newTab: action.newTab ?? false },
    };
  };

  const sorted = [...assessments].sort(
    (x, y) =>
      Number(!!x.makeup_of_id) - Number(!!y.makeup_of_id) ||
      (x.date ?? courseOf.get(x.course_id ?? "")?.date ?? "9999").localeCompare(
        y.date ?? courseOf.get(y.course_id ?? "")?.date ?? "9999",
      ) ||
      x.title.localeCompare(y.title, "fr", { numeric: true }),
  );
  const rows = sorted.map(toRow);
  const correcting = rows.filter((r) => r.stage === "correct");
  const graded = new Set(
    assessments
      .filter((a) => !a.makeup_of_id && !a.is_bonus && !isUngradedReview(a))
      .map((a) => a.id),
  );
  return {
    assessments,
    groups,
    rows,
    published: [...graded].filter((id) => published.has(id)).length,
    toCorrect: {
      remaining: correcting.reduce((n, r) => n + r.waiting, 0),
      total: correcting.reduce((n, r) => n + r.handled + r.waiting, 0),
    },
  };
}
