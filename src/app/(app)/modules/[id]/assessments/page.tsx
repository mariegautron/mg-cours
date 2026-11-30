import { isSessionReady, isSubjectToBuild } from "@/lib/prep-status";
import { kindOption, type AssessmentKind } from "@/lib/assessments/kind";
import { appliedCoefficient } from "@/lib/ynov/notation";
import { isOralAssessment } from "@/lib/assessments/oral";
import { evaluatedLabel } from "@/lib/assessments/evaluated-expectations";
import { listAssessmentExpectations } from "@/lib/assessments/expectation-queries";
import { getModuleExpectations } from "@/lib/modules/queries";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";

import { listModuleGroups } from "@/lib/students/queries";
import { weightingSentence } from "@/lib/schools/rules";
import { isProgressReview, isUngradedReview } from "@/lib/assessments/progress-review";
import { countDoneReviews } from "@/lib/assessments/review-targets";
import { getResolvedRulesForModule } from "@/lib/settings/rules-queries";
import { todayInParis } from "@/lib/modules/next-session";
import { loadMakeupGroups, makeupEnrolled } from "@/lib/assessments/makeup-queries";
import { examKindOf } from "@/lib/assessments/exam-kind";
import { DayJBlock } from "@/components/assessments/day-j-block";
import {
  dayJReadiness,
  espaceUpToDate,
  submitModeOf,
  upcomingAssessments,
} from "@/lib/assessments/day-j";
import { loadDayJExtras } from "@/lib/assessments/day-j-queries";
import { SubjectStatusBadge } from "@/components/assessments/subject-status-badge";
import { Pill } from "@/components/dashboard/pill";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { plannedMessage, plannedProgress, requirementLabel } from "@/lib/assessments/module-notes";
import {
  buildTimeline,
  courseCellLabel,
  courseHeader,
  frameStatus,
  gridStatus,
  type CellKind,
  type Status,
  type TimelineCell,
} from "@/lib/assessments/module-overview";
import {
  listModuleAssessments,
  moduleNoteProgress,
  moduleStudentAverages,
} from "@/lib/assessments/queries";
import { getModule, getModuleCourses } from "@/lib/modules/queries";
import { getModuleProject } from "@/lib/projects/queries";
import { PROJECT_ROLE_LABELS } from "@/lib/ynov/project-skeleton";

export async function generateMetadata({
  params,
}: PageProps<"/modules/[id]/assessments">): Promise<Metadata> {
  const { id } = await params;
  const mod = await getModule(id);
  return { title: mod ? `Évaluations — ${mod.name}` : "Évaluations" };
}

const CELL_STYLE: Record<CellKind, string> = {
  launch: "bg-primary text-primary-foreground font-bold",
  work: "bg-primary/15 border border-primary/40",
  due: "bg-primary text-primary-foreground font-bold",
  oral: "bg-primary text-primary-foreground font-bold",
  solo: "bg-muted border border-status-published",
};

const STATUS_TONE = { ok: "ok", warn: "warn", build: "warn" } as const;

function StatusRow({ label, status }: { label: string; status: Status }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t py-2 text-sm">
      <span>{label}</span>
      <Pill tone={STATUS_TONE[status.tone]} className="whitespace-normal">
        {status.label}
      </Pill>
    </div>
  );
}

export default async function ModuleAssessmentsPage({
  params,
}: PageProps<"/modules/[id]/assessments">) {
  const { id } = await params;
  const mod = await getModule(id);
  if (!mod) notFound();

  const [assessments, progress, averages, courses, project, resolvedRules] = await Promise.all([
    listModuleAssessments(id),
    moduleNoteProgress(id, mod.total_hours),
    moduleStudentAverages(id),
    getModuleCourses(id),
    getModuleProject(id),
    getResolvedRulesForModule(id),
  ]);
  // Coefficient appliqué : imposé par l'école s'il existe, sinon la règle groupe / individuel.
  // Libellé du type unique (lot 5) ; l'ancien texte seulement si `kind` est vide.
  const typeLabelOf = (a: { kind: AssessmentKind | null; type: string | null }) =>
    a.kind ? kindOption(a.kind).label : a.type;
  const coef = (a: { is_group_grade: boolean; coefficient_override: number | null }) =>
    appliedCoefficient(a.is_group_grade, a.coefficient_override, resolvedRules.rules);

  const [expectations, evaluated] = await Promise.all([
    getModuleExpectations(id),
    listAssessmentExpectations(assessments.map((a) => a.id)),
  ]);
  const expectationCount = expectations.length;

  // Ordre de lecture : date la plus ancienne d'abord, puis titre (P1 avant P2, P10 après P9).
  const regular = assessments
    .filter((a) => !a.makeup_of_id)
    .sort(
      (x, y) =>
        (x.date ?? "9999").localeCompare(y.date ?? "9999") ||
        x.title.localeCompare(y.title, "fr", { numeric: true }),
    );
  const planned = plannedProgress(progress.requirement, assessments);
  const makeups = assessments.filter((a) => a.makeup_of_id);
  const timeline = buildTimeline(
    courses.map((c) => ({
      id: c.id,
      title: c.title,
      date: c.session_date,
      toBuild: !isSessionReady(c),
    })),
    regular.map((a) => ({
      id: a.id,
      title: a.title,
      courseId: a.course_id,
      role: a.project_role,
      isGroupGrade: a.is_group_grade,
      type: a.type,
      makeup: false,
      inProject: !!a.project_id,
      ungraded: isUngradedReview(a),
    })),
  );
  const byId = new Map(assessments.map((a) => [a.id, a]));
  const ordered = timeline.map((row) => byId.get(row.assessmentId)!).filter(Boolean);
  const dueSessions = new Set(timeline.filter((r) => r.dueSession).map((r) => r.assessmentId));
  // Hors séance : par date (la plus ancienne d'abord), puis par titre (P1 avant P2, P10 après P9).
  const unplaced = regular
    .filter((a) => !timeline.some((r) => r.assessmentId === a.id))
    .sort(
      (x, y) =>
        (x.date ?? "9999").localeCompare(y.date ?? "9999") ||
        x.title.localeCompare(y.title, "fr", { numeric: true }),
    );
  const cards = [...ordered, ...unplaced];
  const moduleGroups = await listModuleGroups(id);
  const evaluatedGroupIds = new Set(regular.flatMap((a) => a.groups.map((g) => g.id)));
  const unevaluatedGroups = moduleGroups.filter((g) => !evaluatedGroupIds.has(g.id));
  const extras = await loadDayJExtras(
    id,
    regular.map((a) => a.id),
  );
  const courseDate = new Map(courses.map((c) => [c.id, c.session_date]));
  const todayIso = todayInParis();
  const dayJOf = (a: (typeof regular)[number]) =>
    dayJReadiness({
      moduleId: id,
      id: a.id,
      title: a.title,
      date: a.date,
      courseId: a.course_id,
      courseDate: a.course_id ? (courseDate.get(a.course_id) ?? null) : null,
      prepStatus: a.prep_status,
      objective: a.objective,
      subject: a.subject,
      deliverableMd: a.deliverable_md,
      evaluatedMd: a.evaluated_md,
      gradingGridId: a.grading_grid_id,
      groupCount: a.groups.length,
      isGroupGrade: a.is_group_grade,
      examKind: a.exam_kind,
      type: a.type,
      whereToSubmit: a.where_to_submit,
      files: a.files,
      isOral: a.project_role === "oral",
      ungradedReview: isUngradedReview(a),
      published: extras.published
        ? espaceUpToDate(extras.published.get(a.id), { ...a, submit_mode: submitModeOf(a) })
        : undefined,
      submitMode: submitModeOf(a),
      qcm: extras.qcm.get(a.id),
    });
  const card = "bg-card rounded-xl border px-5 py-4";
  // Points d'étape : « 2 retours terminés sur 4 », jamais une note.
  const reviewDone = await countDoneReviews(
    assessments.filter((a) => isProgressReview(a)).map((a) => a.id),
  );
  const reviewTotal = (a: (typeof assessments)[number]) =>
    a.is_group_grade
      ? a.groups.length
      : new Set(
          moduleGroups
            .filter((g) => a.groups.some((x) => x.id === g.id))
            .flatMap((g) => g.members.map((m) => m.id)),
        ).size;
  const titleOf = new Map(assessments.map((a) => [a.id, a.title]));
  // Rattrapage : seulement les personnes inscrites, pas tous les groupes de l'évaluation d'origine.
  const enrolled = await makeupEnrolled(makeups.map((m) => m.id));
  const targetIds = (a: (typeof assessments)[number]): string[] => {
    if (a.makeup_of_id) return (enrolled.get(a.id) ?? []).map((s) => s.id);
    if (a.is_group_grade) return a.groups.map((g) => g.id);
    return [
      ...new Set(
        moduleGroups
          .filter((g) => a.groups.some((x) => x.id === g.id))
          .flatMap((g) => g.members.map((m) => m.id)),
      ),
    ];
  };
  // Toutes les copies attendues sont notées (absences posées comprises) : plus rien à préparer.
  const isAllGraded = (a: (typeof assessments)[number]) => {
    const targets = targetIds(a);
    const handled = new Set(a.handledIds);
    return !isUngradedReview(a) && targets.length > 0 && targets.every((t) => handled.has(t));
  };
  const makeupRowsAll = (await loadMakeupGroups(id)).flatMap((g) => g.rows);
  // Absence excusée pas encore rattrapée : « rattrapage en attente » à côté de la moyenne.
  const makeupPendingIds = new Set(
    makeupRowsAll.filter((r) => r.step !== "done").map((r) => r.student.id),
  );

  return (
    <div className="mx-auto max-w-[112rem] space-y-4">
      {/* En-tête (DA « Atelier ») : titre, une ligne de chiffres, actions alignées à droite. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1>Évaluations</h1>
          <p role="status" className="text-muted-foreground mt-1 text-sm">
            <strong className="text-foreground font-semibold">{mod.total_hours} h</strong> de cours
            ·{" "}
            <strong className="text-foreground font-semibold">{progress.requirement.total}</strong>{" "}
            note{progress.requirement.total > 1 ? "s" : ""} exigée
            {progress.requirement.total > 1 ? "s" : ""} · Prévues{" "}
            <strong className="text-foreground font-semibold">
              {planned.planned} / {planned.required}
            </strong>{" "}
            ({planned.plannedGroup} de groupe, {planned.plannedIndividual} individuelle
            {planned.plannedIndividual > 1 ? "s" : ""}) · Notées{" "}
            <strong className="text-foreground font-semibold">
              {progress.enteredTotal} / {progress.requirement.total}
            </strong>
          </p>
          <p className="text-muted-foreground-2 text-[0.8125rem]">
            {requirementLabel(mod.total_hours, progress).includes("à confirmer")
              ? "Volume hors palier, à confirmer. "
              : ""}
            {plannedMessage(planned)}
          </p>
          {/* Phrase d'aide repliable (lot 4, point 16). */}
          <details className="text-muted-foreground text-sm">
            <summary className="min-h-11 cursor-pointer py-2">Comment c’est organisé ?</summary>
            Le projet fil rouge porte le brief et le contexte ; chaque évaluation porte ses attendus
            et sa grille, et un point d’étape (noté ou non) fait le point avec les groupes. Clique
            une évaluation pour la préparer.
          </details>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild>
            <Link href={`/modules/${id}/assessments/add`}>
              <Plus aria-hidden />
              Ajouter une évaluation
            </Link>
          </Button>
        </div>
      </div>

      <p className="text-sm">
        <Link
          href={`/modules/${id}/expectations#couverture`}
          className="underline underline-offset-2"
        >
          Couverture des attendus (cours et évaluations)
        </Link>
      </p>

      {regular.length > 0 && unevaluatedGroups.length > 0 ? (
        <div role="alert" className="border-status-todo bg-muted rounded-xl border p-3 text-sm">
          {unevaluatedGroups.map((g) => (
            <p key={g.id}>
              <strong>{/^groupe\b/i.test(g.name) ? g.name : `Groupe ${g.name}`}</strong> n’est
              évalué nulle part. Coche-le dans une évaluation (« Modifier »).
            </p>
          ))}
        </div>
      ) : null}

      {/* Projet fil rouge : une seule ligne. */}
      <section
        aria-labelledby="proj"
        className="bg-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-5 py-3"
      >
        <span className="text-muted-foreground text-[0.8125rem]">Projet fil rouge</span>
        <h2 id="proj" className="min-w-0 flex-1 text-sm font-medium">
          {project ? project.title : "Pas encore de projet"}
        </h2>
        {project ? (
          <Pill tone={project.brief_md.trim() ? "ok" : "warn"}>
            {project.brief_md.trim() ? "Brief rédigé" : "Brief à rédiger"}
            {project.themes.length ? ` · ${project.themes.length} thèmes` : ""}
          </Pill>
        ) : null}
        <Button asChild variant="secondary">
          <Link href={`/modules/${id}/project`}>
            {project ? "Modifier le brief" : "Créer le projet"}
          </Link>
        </Button>
        {project ? null : (
          <Button asChild variant="ghost">
            <Link href={`/modules/${id}/project/reuse`}>Partir d’un projet existant</Link>
          </Button>
        )}
      </section>

      {cards.length === 0 ? (
        <EmptyState
          title="Pas encore d’évaluation"
          description={
            project
              ? "Le projet fil rouge existe : ajoute ses évaluations et ses points d’étape."
              : "Commence par le projet fil rouge : il porte le brief des évaluations. Tu peux aussi créer directement une évaluation."
          }
          actions={[
            project
              ? { label: "Modifier le brief", href: `/modules/${id}/project` }
              : { label: "Créer le projet", href: `/modules/${id}/project` },
            {
              label: "Ajouter une évaluation",
              href: `/modules/${id}/assessments/add`,
            },
          ]}
        />
      ) : (
        <>
          <section aria-labelledby="assessments-list">
            <h2 id="assessments-list" className="mb-3 text-sm font-semibold">
              Évaluations ({assessments.length}){" "}
              {assessments.length > planned.planned ? (
                <span className="text-muted-foreground ml-2 font-sans text-sm font-normal">
                  dont {assessments.length - planned.planned} hors notes exigées (rattrapages,
                  points d’étape, bonus…)
                </span>
              ) : null}
            </h2>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[...cards, ...makeups].map((a) => {
                const oral = isOralAssessment(a);
                const review = isUngradedReview(a);
                const allGraded = isAllGraded(a);
                const frame = frameStatus({
                  hasDate: !!a.date || !!(a.course_id && courseDate.get(a.course_id)),
                  whereOk:
                    ["qcm", "oral", "in_class"].includes(examKindOf(a)) ||
                    submitModeOf(a) === "app" ||
                    !!a.where_to_submit?.trim(),
                  objective: a.objective,
                  subject: a.subject,
                  deliverableMd: a.deliverable_md,
                  evaluatedMd: a.evaluated_md,
                  isOral: a.project_role === "oral",
                  date: a.date,
                  oralStartTime: a.oral_start_time,
                });
                return (
                  <li key={a.id} className={`${card} flex flex-col`}>
                    <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
                      <h3 id={`ev-${a.id}`} className="min-w-0 text-sm font-semibold">
                        <Link
                          href={`/modules/${id}/assessments/${a.id}`}
                          className="focus-visible:ring-ring rounded-sm underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                        >
                          {a.title}
                        </Link>
                      </h3>
                      <span className="flex flex-wrap gap-1.5">
                        {review ? (
                          <Pill tone="key">Point d’étape · sans note</Pill>
                        ) : (
                          <Pill>
                            {a.is_group_grade ? "Groupe" : "Individuelle"} ×{coef(a)}
                          </Pill>
                        )}
                        {a.is_bonus ? <Pill tone="key">Bonus certification</Pill> : null}
                        {a.needs_review ? <Pill tone="warn">Reprise : à relire</Pill> : null}
                        {!review && isProgressReview(a) ? (
                          <Pill tone="key">Point d’étape · noté</Pill>
                        ) : null}
                      </span>
                    </div>
                    <p className="text-muted-foreground mb-1 text-[0.8125rem]">
                      {a.makeup_of_id ? "Rattrapage · " : ""}
                      {a.project_role ? `${PROJECT_ROLE_LABELS[a.project_role]} · ` : ""}
                      {/* Même coefficient que le badge : celui de la règle de l'école, qui fait la moyenne. */}
                      {review
                        ? `Point d’étape · sans note · ${
                            a.review_for_id && titleOf.get(a.review_for_id)
                              ? `pour ${titleOf.get(a.review_for_id)}`
                              : "pas encore rattaché"
                          } · `
                        : `${typeLabelOf(a) ? `${typeLabelOf(a)} · ` : ""}coefficient ${coef(a)} · `}
                      {(a.makeup_of_id
                        ? (enrolled.get(a.id) ?? []).map((s) => s.name)
                        : a.groups.map((g) => g.name)
                      ).join(", ") || "—"}
                      {review ? "" : ` · sur ${a.maxScore}`}
                      {a.date ? ` · ${new Date(a.date).toLocaleDateString("fr-FR")}` : ""}
                      {dueSessions.has(a.id) ? "" : ""}
                    </p>
                    <div className="mb-1 text-sm">
                      <span className="text-muted-foreground">Sujet : </span>
                      <SubjectStatusBadge
                        moduleId={id}
                        assessmentId={a.id}
                        title={a.title}
                        status={a.prep_status}
                      />
                    </div>
                    <StatusRow
                      label="Cadre pour les étudiant·es"
                      status={
                        allGraded
                          ? { tone: "ok", label: "Évaluation passée" }
                          : isSubjectToBuild(a) && frame.tone === "ok"
                            ? { tone: "warn", label: "Rédigé, à passer en Prête" }
                            : frame
                      }
                    />
                    <StatusRow
                      label="Grille de correction"
                      status={
                        isUngradedReview(a) && !a.grading_grid
                          ? { tone: "ok", label: "Pas nécessaire" }
                          : gridStatus(a.grading_grid?.name ?? null)
                      }
                    />
                    {evaluated.available ? (
                      <StatusRow
                        label="Attendus évalués"
                        status={{
                          tone: (evaluated.byAssessment.get(a.id)?.length ?? 0) > 0 ? "ok" : "warn",
                          label: evaluatedLabel(
                            evaluated.byAssessment.get(a.id)?.length ?? 0,
                            expectationCount,
                          ),
                        }}
                      />
                    ) : null}
                    <StatusRow
                      label={review ? "Retours" : "Notes"}
                      status={
                        review
                          ? {
                              tone:
                                (reviewDone.get(a.id) ?? 0) >= reviewTotal(a) && reviewTotal(a) > 0
                                  ? "ok"
                                  : "warn",
                              label: `${reviewDone.get(a.id) ?? 0} retour${(reviewDone.get(a.id) ?? 0) > 1 ? "s" : ""} terminé${(reviewDone.get(a.id) ?? 0) > 1 ? "s" : ""} sur ${reviewTotal(a)}`,
                            }
                          : a.inProgressCount > 0
                            ? {
                                tone: "warn",
                                label: `En cours (${a.inProgressCount} copie${a.inProgressCount > 1 ? "s" : ""} à finir)`,
                              }
                            : a.gradeCount > 0
                              ? { tone: "ok", label: "Notée" }
                              : { tone: "warn", label: "À noter" }
                      }
                    />
                    {!a.makeup_of_id && !allGraded ? (
                      <DayJBlock
                        dayJ={dayJOf(a)}
                        titleId={`dayj-${a.id}`}
                        collapsible
                        defaultOpen={
                          !dayJOf(a).allReady && upcomingAssessments([a], todayIso, 7).length > 0
                        }
                      />
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        asChild
                        variant={allGraded || frame.tone === "ok" ? "default" : "outline"}
                        className="flex-auto"
                      >
                        <Link
                          href={
                            oral
                              ? `/modules/${id}/assessments/${a.id}/oral`
                              : allGraded || frame.tone === "ok"
                                ? `/modules/${id}/assessments/${a.id}/correct`
                                : `/modules/${id}/assessments/${a.id}`
                          }
                          aria-describedby={`ev-${a.id}`}
                        >
                          {allGraded
                            ? "Revoir les copies"
                            : oral
                              ? "Faire passer l’oral"
                              : review && frame.tone === "ok"
                                ? "Commenter"
                                : frame.tone !== "ok"
                                  ? "Préparer"
                                  : a.gradeCount + a.inProgressCount > 0
                                    ? "Continuer la correction"
                                    : "Corriger"}
                          <span className="sr-only"> : {a.title}</span>
                        </Link>
                      </Button>
                      {oral && !allGraded && frame.tone !== "ok" ? (
                        <Button asChild variant="outline">
                          <Link
                            href={`/modules/${id}/assessments/${a.id}`}
                            aria-describedby={`ev-${a.id}`}
                          >
                            Préparer<span className="sr-only"> : {a.title}</span>
                          </Link>
                        </Button>
                      ) : null}
                      {a.gradeCount + a.inProgressCount > 0 ? (
                        <Button asChild variant="outline">
                          <Link
                            href={`/modules/${id}/assessments/${a.id}/results`}
                            aria-describedby={`ev-${a.id}`}
                          >
                            Voir les résultats
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {courses.length > 0 ? (
            <section aria-labelledby="mxt" className={card}>
              <h2 id="mxt" className="mb-3 text-sm font-semibold">
                Séances et évaluations : où chacune tombe
              </h2>
              {makeups.some((m) => m.date) ? (
                <ul className="mb-3 space-y-1 text-sm">
                  {makeups
                    .filter((m) => m.date)
                    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))
                    .map((m) => (
                      <li key={m.id}>
                        <Link
                          href={`/modules/${id}/assessments/${m.id}`}
                          className="font-semibold underline-offset-2 hover:underline"
                        >
                          {m.title}
                        </Link>{" "}
                        ·{" "}
                        {new Date(`${m.date!.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}
                        {" · rattrapage"}
                      </li>
                    ))}
                </ul>
              ) : null}
              <div
                role="region"
                aria-label="Frise des séances et des évaluations, défilable"
                tabIndex={0}
                className="focus-visible:ring-ring overflow-x-auto rounded-md focus-visible:ring-2 focus-visible:outline-none"
              >
                <table className="w-full min-w-[44rem] border-separate border-spacing-x-2 border-spacing-y-1.5 text-[0.8125rem]">
                  <caption className="sr-only">
                    Quelles séances alimentent quels rendus, évaluation par évaluation
                  </caption>
                  <thead>
                    <tr>
                      <td />
                      {courses.map((c, i) => {
                        const h = courseHeader(
                          {
                            id: c.id,
                            title: c.title,
                            date: c.session_date,
                            toBuild: !isSessionReady(c),
                          },
                          i + 1,
                        );
                        return (
                          <th
                            key={c.id}
                            scope="col"
                            className="text-muted-foreground px-1 text-center font-semibold"
                          >
                            Séance {h.number}
                            <br />
                            {h.when}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row" className="py-1 pr-2 text-left align-middle">
                        <strong className="text-sm">Cours</strong>
                        <span className="text-muted-foreground block">Ce que tu enseignes</span>
                      </th>
                      {courses.map((c) => {
                        const l = courseCellLabel({
                          id: c.id,
                          title: c.title,
                          date: c.session_date,
                          toBuild: !isSessionReady(c),
                        });
                        return (
                          <td
                            key={c.id}
                            className={`min-h-11 rounded-xl px-2 py-2 text-center ${
                              l.todo ? "text-muted-foreground border border-dashed" : "bg-muted/60"
                            }`}
                          >
                            {l.text}
                          </td>
                        );
                      })}
                    </tr>
                    {timeline.map((row) => {
                      const cells: React.ReactNode[] = [];
                      const sorted: TimelineCell[] = [...row.cells].sort((a, b) => a.col - b.col);
                      let col = 0;
                      for (const cell of sorted) {
                        if (cell.col > col) {
                          cells.push(<td key={`g${col}`} colSpan={cell.col - col} />);
                        }
                        cells.push(
                          <td
                            key={`c${cell.col}`}
                            colSpan={cell.span}
                            className={`rounded-xl px-2 py-2 text-center ${CELL_STYLE[cell.kind]}`}
                          >
                            {cell.label}
                          </td>,
                        );
                        col = cell.col + cell.span;
                      }
                      if (col < courses.length) {
                        cells.push(<td key="rest" colSpan={courses.length - col} />);
                      }
                      return (
                        <tr key={row.assessmentId}>
                          <th scope="row" className="py-1 pr-2 text-left align-middle">
                            <strong className="text-sm">{row.title}</strong>
                            <span className="text-muted-foreground block">{row.subtitle}</span>
                          </th>
                          {row.cells.length ? cells : <td colSpan={courses.length} />}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-muted-foreground mt-3 text-[0.8125rem]">
                Une évaluation de groupe de plus, ou une évaluation individuelle de plus, si tu veux
                plus de notes que les {progress.requirement.total} exigées.
              </p>
            </section>
          ) : null}
        </>
      )}

      {averages.length > 0 ? (
        <section aria-labelledby="averages" className={card}>
          <h2 id="averages" className="mb-3 text-sm font-semibold">
            Moyennes pondérées
            {averages.some((a) => a.noted < a.expected) ? (
              <span className="text-sun ml-2 text-base font-semibold">· provisoires</span>
            ) : null}
          </h2>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="p-2 text-left">
                    Étudiant·e
                  </th>
                  <th scope="col" className="p-2 text-left">
                    Moyenne /20
                  </th>
                </tr>
              </thead>
              <tbody>
                {averages.map(({ student, average, bonusEffect, noted, expected }) => (
                  <tr key={student.id} className="border-t">
                    <td className="p-2">
                      <Link
                        href={`/students/${student.id}`}
                        className="underline underline-offset-2"
                      >
                        {student.first_name} {student.last_name}
                      </Link>
                    </td>
                    <td className="p-2">
                      {average.average !== null ? average.average.toFixed(2) : "—"}
                      {makeupPendingIds.has(student.id) ? (
                        <span className="text-sun block text-xs font-semibold">
                          rattrapage en attente
                        </span>
                      ) : noted < expected ? (
                        <span className="text-sun block text-xs font-semibold">
                          provisoire : {noted} note{noted > 1 ? "s" : ""} sur {expected}
                        </span>
                      ) : null}
                      {bonusEffect !== null && bonusEffect >= 0.005 ? (
                        <span className="text-muted-foreground block text-xs">
                          dont bonus certification +{bonusEffect.toFixed(2)}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-muted-foreground mt-2 text-sm">
            {weightingSentence(resolvedRules)} Chaque note est ramenée sur 20 avant le calcul.{" "}
            {resolvedRules.isDefault ? (
              <Link href={`/modules/${id}/edit`} className="underline underline-offset-2">
                Choisir l’école
              </Link>
            ) : null}
          </p>
        </section>
      ) : null}
    </div>
  );
}
