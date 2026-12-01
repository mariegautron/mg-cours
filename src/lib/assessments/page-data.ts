import "server-only";

import { loadCopyReceived } from "@/lib/assessments/received-copies";
import {
  buildSessionSections,
  toObservationLines,
} from "@/app/(app)/modules/[id]/assessments/grading-sections";
import type { AssessmentSummaryData } from "@/components/assessments/assessment-summary";
import { dayJReadiness, espaceUpToDate, submitModeOf } from "@/lib/assessments/day-j";
import { loadDayJExtras } from "@/lib/assessments/day-j-queries";
import { examKindOf } from "@/lib/assessments/exam-kind";
import { listAssessmentExpectations } from "@/lib/assessments/expectation-queries";
import { incompleteCopies, publishedIncomplete } from "@/lib/assessments/incomplete";
import { assessmentKindOf, kindBlocks } from "@/lib/assessments/kind";
import { excusedStudentIds } from "@/lib/assessments/makeup";
import { loadMakeupGroups } from "@/lib/assessments/makeup-queries";
import { isOralAssessment } from "@/lib/assessments/oral";
import { oralCoversAllGroups } from "@/lib/assessments/oral-slots";
import { correctionOverview } from "@/lib/assessments/overview";
import { expectedEnd } from "@/lib/assessments/pace";
import { assessmentStage, stageAction } from "@/lib/assessments/primary-action";
import { isProgressReview, isUngradedReview } from "@/lib/assessments/progress-review";
import {
  getAssessment,
  getGradesByAssessment,
  listGroupGradeMembers,
} from "@/lib/assessments/queries";
import { canPresent } from "@/lib/assessments/subject";
import { submissionRows } from "@/lib/assessments/submission-rows";
import { gradingTargets } from "@/lib/assessments/targets";
import { deadlineOf } from "@/lib/deposits/rules";
import { expectationsCitedByCriteria } from "@/lib/modules/expectation-coverage";
import { activeSpaceStudentIds } from "@/lib/modules/frise-queries";
import { todayInParis } from "@/lib/modules/next-session";
import { getModuleCourses, getModuleExpectations } from "@/lib/modules/queries";
import { listModuleObservations } from "@/lib/notebook/queries";
import { groupByOwner } from "@/lib/projects/submission-items";
import { themeTitleByGroup } from "@/lib/projects/queries";
import { listSubmissionItems } from "@/lib/projects/submission-queries";
import { getQuizByAssessment, listAttempts } from "@/lib/quiz/queries";
import { listResultLinks } from "@/lib/result-links/queries";
import { getSchoolRulesForModule } from "@/lib/settings/rules-queries";
import { createClient } from "@/lib/supabase/server";
import { appliedCoefficient } from "@/lib/ynov/notation";

const fullName = (s: { first_name: string; last_name: string }) => `${s.first_name} ${s.last_name}`;

type Assessment = NonNullable<Awaited<ReturnType<typeof getAssessment>>>;

/** Évaluations liées : originale d'un rattrapage, rattrapage préparé, évaluation copiée. */
async function loadRelated(assessment: Assessment) {
  const supabase = await createClient();
  const columns = "id, title, kind, type, exam_kind, module_id, module:module_id(name)";
  const byId = (id: string | null) =>
    id
      ? supabase.from("assessment").select(columns).eq("id", id).maybeSingle()
      : Promise.resolve({ data: null, error: null });
  const [original, copiedFrom, makeup, gridUse] = await Promise.all([
    byId(assessment.makeup_of_id),
    byId(assessment.copied_from_id),
    supabase
      .from("assessment")
      .select("id, title, assessment_student(student_id)")
      .eq("makeup_of_id", assessment.id)
      .maybeSingle(),
    assessment.grading_grid_id
      ? supabase
          .from("assessment")
          .select("module_id")
          .eq("grading_grid_id", assessment.grading_grid_id)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const { error } of [original, copiedFrom, makeup, gridUse]) if (error) throw error;
  return {
    original: original.data,
    copiedFrom: copiedFrom.data,
    makeup: makeup.data
      ? {
          id: makeup.data.id,
          title: makeup.data.title,
          enrolled: makeup.data.assessment_student.length,
        }
      : null,
    gridModules: new Set((gridUse.data ?? []).map((u) => u.module_id)).size,
  };
}

/** Où en est le retour de chaque personne ou groupe (point d'étape non noté). */
async function loadReviewStates(assessmentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("progress_review")
    .select("subject_id, state, published_at, global_comment")
    .eq("assessment_id", assessmentId);
  if (error) throw error;
  return new Map(
    data.map((r) => [
      r.subject_id,
      r.state === "done" || r.published_at
        ? ("done" as const)
        : r.global_comment?.trim()
          ? ("in_progress" as const)
          : ("todo" as const),
    ]),
  );
}

/** Tout ce qu'affiche la page d'une évaluation ; `null` si elle n'est pas dans ce module. */
export async function getAssessmentPageData(moduleId: string, assessmentId: string) {
  const assessment = await getAssessment(assessmentId);
  if (!assessment || assessment.module_id !== moduleId) return null;
  const ungraded = isUngradedReview(assessment);
  const isOral = isOralAssessment(assessment);

  const [
    grades,
    observations,
    courses,
    expectations,
    evaluated,
    { grading },
    related,
    themes,
    submissions,
    makeupGroups,
    quiz,
    dayJExtras,
    resultLinks,
    reviewStates,
  ] = await Promise.all([
    getGradesByAssessment(assessmentId),
    listModuleObservations(moduleId),
    getModuleCourses(moduleId),
    getModuleExpectations(moduleId),
    listAssessmentExpectations([assessmentId]),
    getSchoolRulesForModule(moduleId),
    loadRelated(assessment),
    themeTitleByGroup(assessment.project_id),
    listSubmissionItems(assessmentId),
    loadMakeupGroups(moduleId),
    assessment.is_group_grade ? null : getQuizByAssessment(assessmentId),
    loadDayJExtras(moduleId, [assessmentId]),
    listResultLinks(assessmentId),
    ungraded ? loadReviewStates(assessmentId) : new Map<string, "done" | "in_progress" | "todo">(),
  ]);
  // Un rattrapage a le type de l'évaluation qu'il rattrape.
  const kind = assessmentKindOf(related.original ?? assessment);
  const blocks = kindBlocks(kind);
  const targets = gradingTargets(assessment.is_group_grade, assessment.groups);
  const people = new Map(
    [...assessment.groups.flatMap((g) => g.members), ...targets.flatMap((t) => t.students)].map(
      (s) => [s.id, fullName(s)],
    ),
  );
  const hasGrades = grades.some((g) => g.value !== null);
  const makeupGroup = makeupGroups.find((g) => g.assessment.id === assessmentId);

  const [overrideRows, attempts, oralCovers, spaceIds, makeupGrades, isReceived] =
    await Promise.all([
      listGroupGradeMembers(grades.filter((g) => g.student_group_id).map((g) => g.id)),
      quiz ? listAttempts(quiz.id) : null,
      isOral && (assessment.grading_grid?.criteria.length ?? 0) > 0
        ? oralCoversAllGroups(
            assessmentId,
            assessment.groups.map((g) => g.id),
          )
        : false,
      hasGrades ? activeSpaceStudentIds(moduleId) : new Set<string>(),
      makeupGroup?.makeup
        ? getGradesByAssessment(makeupGroup.makeup.id, { skipRewrite: true })
        : [],
      loadCopyReceived([{ id: assessmentId, kind, is_group_grade: assessment.is_group_grade }]),
    ]);

  const tracksSubmissions = submissions.available && blocks.submissions;
  const submittedQuiz = attempts
    ? new Set(attempts.filter((a) => a.status === "submitted").map((a) => a.studentId))
    : null;
  const sections = buildSessionSections({
    moduleId,
    assessment,
    grades,
    overrideRows,
    observations: toObservationLines(observations),
    themes,
    submissions: tracksSubmissions ? groupByOwner(submissions.items) : undefined,
  });

  /** Absence excusée : où en est le rattrapage de la personne. */
  const makeupFor = (studentId: string) => {
    const row = makeupGroup?.rows.find((r) => r.student.id === studentId);
    if (!row) return null;
    const makeup = makeupGroup?.makeup;
    const href = makeup
      ? `/modules/${moduleId}/assessments/${makeup.id}`
      : `/modules/${moduleId}/rattrapages`;
    if (row.step === "done") {
      const value = makeupGrades.find((g) => g.student_id === studentId)?.value;
      const note =
        value == null ? "" : ` · ${value.toLocaleString("fr-FR")}/${assessment.maxScore}`;
      return { label: `Rattrapé·e${note}`, href };
    }
    if (row.step === "to_enroll") return { label: "Excusé·e · à inscrire au rattrapage", href };
    return { label: `Excusé·e · rattrapage ${makeup ? "préparé" : "à prévoir"}`, href };
  };
  const overview = correctionOverview(
    sections.flatMap((section) =>
      section.items.map((item) => ({
        id: item.id,
        title: item.title,
        // Note individuelle : le groupe de la personne ; note de groupe : le thème du projet.
        context: assessment.is_group_grade ? item.theme : section.title,
        members: item.members?.map((m) => m.name),
        grade: item.grade ?? null,
        reviewState: ungraded ? (reviewStates.get(item.id) ?? "todo") : undefined,
        received: submittedQuiz
          ? submittedQuiz.has(item.id)
          : !assessment.is_group_grade && tracksSubmissions
            ? (item.submissions?.length ?? 0) > 0
            : undefined,
        attendance: item.grade?.attendance ?? null,
        makeup: makeupFor(item.id),
      })),
    ),
    (assessment.grading_grid?.criteria ?? []).map((c) => c.id),
    assessment.auto_validated_criterion_ids,
  );

  const courseIndex = courses.findIndex((c) => c.id === assessment.course_id);
  const course =
    courseIndex === -1
      ? null
      : {
          number: courseIndex + 1,
          title: courses[courseIndex].title,
          date: courses[courseIndex].session_date,
          startTime: courses[courseIndex].start_time?.slice(0, 5) ?? null,
        };
  const date = assessment.date ?? course?.date ?? null;
  const today = todayInParis();
  const published = resultLinks.byStudent;
  const incomplete = incompleteCopies(grades, assessment.groups);

  // Un seul chemin pour corriger : l'oral dans « Faire passer l'oral » (quand chaque groupe a son
  // créneau), un QCM classique dans son suivi, le reste sur la page de correction.
  const base = `/modules/${moduleId}/assessments/${assessmentId}`;
  const isClassicQuiz = !!quiz && quiz.correction_mode !== "open_questions";
  const correctHref = isOral
    ? `${base}/oral`
    : isClassicQuiz
      ? `${base}/quiz/links#follow`
      : `${base}/correct`;
  const stage = assessmentStage({
    subjectReady: canPresent(assessment.prep_status) || !blocks.subject,
    date,
    today,
    expected: overview.total,
    handled: overview.done,
    started: overview.done + overview.inProgress > 0,
    published: published.size > 0,
    ungraded,
  });
  const primary = stageAction(stage, {
    base,
    moduleId,
    assessmentId,
    correctHref,
    kind: isOral ? "oral" : isClassicQuiz ? "quiz" : "copies",
    ungraded,
    // Même compte que la liste et les pastilles : seulement les copies rendues.
    remaining: overview.rows.filter((r) => r.state !== "done" && isReceived(assessmentId, r.id))
      .length,
  });

  /** Personnes dont la note a changé depuis sa publication. */
  const changed = grades.flatMap((g) => {
    if (g.value === null) return [];
    const ids = g.student_group_id
      ? (assessment.groups.find((x) => x.id === g.student_group_id)?.members ?? []).map((m) => m.id)
      : g.student_id
        ? [g.student_id]
        : [];
    return ids
      .filter((id) => {
        const link = published.get(id);
        return link && Date.parse(g.updated_at) > Date.parse(link.published_at);
      })
      .map((id) => people.get(id) ?? "Étudiant·e");
  });

  const summary: AssessmentSummaryData = {
    done: overview.done,
    total: overview.total,
    ungraded,
    average: overview.average,
    maxScore: assessment.maxScore,
    publishedCount: published.size,
    makeups: {
      total: makeupGroup?.rows.length ?? 0,
      done: makeupGroup?.rows.filter((r) => r.step === "done").length ?? 0,
    },
    expectedEnd: ungraded
      ? null
      : expectedEnd({
          gradedAt: grades.filter((g) => g.value !== null).map((g) => g.created_at),
          remaining: overview.total - overview.done,
          today,
        }),
    today,
  };

  return {
    assessment,
    kind,
    blocks,
    coefficient: appliedCoefficient(
      assessment.is_group_grade,
      assessment.coefficient_override,
      grading,
    ),
    related,
    people,
    course,
    date,
    overview,
    summary,
    stage,
    primary,
    correctHref,
    /** Page qui ouvre une copie précise (`?copy=`). */
    copyHref: oralCovers ? `${base}/oral` : `${base}/correct`,
    isOral,
    ungraded,
    isReview: isProgressReview(assessment),
    hasGrades,
    hasQuiz: !!quiz,
    published,
    changed,
    incompletePublished: publishedIncomplete(incomplete, new Set(published.keys())),
    /** Personnes notées sans espace actif : leur note n'y arrivera pas. */
    withoutSpace: hasGrades
      ? targets
          .flatMap((t) => t.students)
          .filter((s) => !spaceIds.has(s.id))
          .map(fullName)
      : [],
    excusedNames: excusedStudentIds(grades).map((id) => people.get(id) ?? "Étudiant·e"),
    submissions:
      tracksSubmissions && targets.length > 0 && examKindOf(assessment) !== "qcm"
        ? {
            rows: submissionRows({
              assessment,
              targets,
              items: submissions.items,
              replaced: submissions.replaced ?? [],
            }),
            deadline:
              deadlineOf(date, assessment.oral_start_time?.slice(0, 5) ?? null)?.toISOString() ??
              null,
          }
        : null,
    unseenCount: new Set((submissions.unseen ?? []).map((u) => u.group_id ?? u.student_id)).size,
    dayJ: dayJReadiness({
      moduleId,
      id: assessmentId,
      title: assessment.title,
      date: assessment.date,
      courseId: assessment.course_id,
      courseDate: course?.date ?? null,
      prepStatus: assessment.prep_status,
      objective: assessment.objective,
      subject: assessment.subject,
      deliverableMd: assessment.deliverable_md,
      evaluatedMd: assessment.evaluated_md,
      gradingGridId: assessment.grading_grid_id,
      groupCount: assessment.groups.length,
      isGroupGrade: assessment.is_group_grade,
      examKind: assessment.exam_kind,
      type: assessment.type,
      whereToSubmit: assessment.where_to_submit,
      files: assessment.files,
      isOral: assessment.project_role === "oral",
      ungradedReview: ungraded,
      published: dayJExtras.published
        ? espaceUpToDate(dayJExtras.published.get(assessmentId), {
            ...assessment,
            submit_mode: submitModeOf(assessment),
          })
        : undefined,
      submitMode: submitModeOf(assessment),
      qcm: dayJExtras.qcm.get(assessmentId),
    }),
    expectations: {
      items: expectations.map((e) => ({ id: e.id, label: e.label })),
      selected: evaluated.byAssessment.get(assessmentId) ?? [],
      available: evaluated.available,
      suggested: expectationsCitedByCriteria(
        (assessment.grading_grid?.criteria ?? []).map((c) => c.reference),
        expectations.map((e) => ({ id: e.id, label: e.label })),
      ),
    },
  };
}
