import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AssessmentExpectations } from "@/components/assessments/assessment-expectations";
import { AssessmentSummary } from "@/components/assessments/assessment-summary";
import { CopiesList } from "@/components/assessments/copies-list";
import { DeleteAssessmentButton } from "@/components/assessments/delete-buttons";
import { GridTab } from "@/components/assessments/grid-tab";
import { IncompletePublishedWarning } from "@/components/assessments/incomplete-published-warning";
import { MakeupPanel } from "@/components/assessments/makeup-panel";
import { MarkDepositsSeen } from "@/components/assessments/mark-deposits-seen";
import { ObjectTabs } from "@/components/assessments/object-tabs";
import { OralTimingForm } from "@/components/assessments/oral-timing-form";
import { RepublishNotice } from "@/components/assessments/republish-notice";
import { SubjectTab } from "@/components/assessments/subject-tab";
import { SubmissionItems } from "@/components/assessments/submission-items";
import { Status } from "@/components/dashboard/pill";
import { DownloadButton } from "@/components/download-button";
import { OpenInWindowButton } from "@/components/present/open-in-window-button";
import { Notice } from "@/components/ui/notice";
import { PageHeader, type HeaderAction } from "@/components/ui/page-header";
import { kindOption } from "@/lib/assessments/kind";
import { getAssessmentPageData } from "@/lib/assessments/page-data";
import { getAssessment } from "@/lib/assessments/queries";
import { canPresent } from "@/lib/assessments/subject";

export async function generateMetadata({
  params,
}: PageProps<"/modules/[id]/assessments/[assessmentId]">): Promise<Metadata> {
  const { assessmentId } = await params;
  const assessment = await getAssessment(assessmentId);
  return { title: assessment?.title ?? "Évaluation" };
}

const dayFmt = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Paris",
  });

/** Une évaluation : les copies d'abord, puis sujet, grille et attendus ; son résumé à droite. */
export default async function AssessmentPage({
  params,
  searchParams,
}: PageProps<"/modules/[id]/assessments/[assessmentId]">) {
  const { id, assessmentId } = await params;
  const justSaved = (await searchParams).enregistre === "1";
  const data = await getAssessmentPageData(id, assessmentId);
  if (!data) notFound();
  const { assessment, blocks, related, course, stage, primary } = data;
  const base = `/modules/${id}/assessments/${assessmentId}`;
  const api = `/api/modules/${id}/assessments/${assessmentId}`;
  const ready = canPresent(assessment.prep_status);

  const presentAction: HeaderAction = {
    id: "ev-present",
    element: (
      <OpenInWindowButton
        href={`/present/modules/${id}/assessments/${assessmentId}`}
        variant={stage === "present" ? "default" : "secondary"}
      >
        Présenter le sujet
      </OpenInWindowButton>
    ),
  };
  // À côté de « Modifier », l'action utile à ce moment : le QCM, les repères ou les résultats.
  const sideAction: HeaderAction | null =
    data.hasGrades && stage !== "send" && stage !== "done"
      ? { id: "ev-res", label: "Voir les résultats", href: `${base}/results` }
      : stage === "done" && !data.ungraded
        ? { id: "ev-corr", label: "Revoir les copies", href: data.correctHref }
        : data.isReview && !data.ungraded
          ? {
              id: "ev-etape",
              label: "Repères et retours",
              href: `${base}/correct?vue=etape`,
            }
          : blocks.quiz && !assessment.is_group_grade && !data.ungraded
            ? { id: "ev-qcm", label: "QCM en ligne", href: `${base}/quiz` }
            : null;
  const quizInMenu =
    blocks.quiz && !assessment.is_group_grade && !data.ungraded && sideAction?.id !== "ev-qcm";

  const typeLabel = assessment.kind ? kindOption(data.kind).label : assessment.type;
  const meta = [
    assessment.is_group_grade ? "Note de groupe" : "Individuelle",
    typeLabel,
    data.ungraded ? "sans note" : `coef ${data.coefficient.toLocaleString("fr-FR")}`,
    course ? `séance ${course.number}` : null,
    data.date ? dayFmt(data.date) : "sans date",
    assessment.groups.map((g) => g.name).join(", "),
  ].filter(Boolean);

  const copies = (
    <>
      {data.isOral && stage !== "send" && stage !== "done" ? (
        <details className="bg-card rounded-xl border px-4 py-1" data-action="ev-oral">
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold">
            Horaires de l’oral
          </summary>
          <div className="pb-3">
            <OralTimingForm
              moduleId={id}
              assessmentId={assessmentId}
              startTime={assessment.oral_start_time?.slice(0, 5) ?? null}
              durationMinutes={assessment.duration_minutes}
              courseStart={course?.startTime ?? null}
            />
          </div>
        </details>
      ) : null}
      <CopiesList
        overview={data.overview}
        review={data.ungraded}
        correctHref={data.copyHref}
        compareHref={
          (assessment.grading_grid?.criteria.length ?? 0) > 0 && !data.ungraded
            ? `${base}/correct?vue=critere`
            : null
        }
      />
      {data.submissions ? (
        <details className="bg-card rounded-xl border px-4 py-1">
          <summary
            id="rendus"
            className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold"
            data-action="ev-zip"
          >
            Rendus déposés (fichiers, liens, tout télécharger)
          </summary>
          <div className="space-y-3 pb-3">
            <p className="text-muted-foreground text-sm">
              Les dépôts des étudiant·es arrivent ici ; tu peux aussi ajouter des fichiers ou des
              liens à la main.
            </p>
            <SubmissionItems
              moduleId={id}
              assessmentId={assessmentId}
              rows={data.submissions.rows}
              deadline={data.submissions.deadline}
            />
          </div>
        </details>
      ) : null}
      {assessment.makeup_of_id || assessment.is_group_grade ? null : (
        <MakeupPanel
          moduleId={id}
          assessmentId={assessmentId}
          excused={data.excusedNames}
          makeup={related.makeup}
        />
      )}
    </>
  );

  const tabs = [
    { key: "copies", label: data.ungraded ? "Retours" : "Copies", content: copies },
    {
      key: "sujet",
      label: "Sujet",
      content: (
        <SubjectTab
          moduleId={id}
          assessment={assessment}
          blocks={blocks}
          dayJ={data.dayJ}
          coefficient={data.coefficient}
          course={course}
          isSchoolGrade={data.kind === "school_grade"}
        />
      ),
    },
    ...(blocks.grid
      ? [
          {
            key: "grille",
            label: "Grille",
            content: (
              <GridTab
                assessment={assessment}
                editHref={`${base}/edit`}
                moduleCount={related.gridModules}
              />
            ),
          },
        ]
      : []),
    ...(blocks.expectations
      ? [
          {
            key: "attendus",
            label: "Attendus",
            content: (
              <section aria-labelledby="at" className="bg-card rounded-xl border p-4">
                <h2 id="at" className="mb-1.5 text-sm font-semibold">
                  Attendus évalués
                </h2>
                <p className="text-muted-foreground mb-2 text-sm">
                  Choisis ceux que l’épreuve vérifie.
                </p>
                <AssessmentExpectations
                  moduleId={id}
                  assessmentId={assessmentId}
                  expectations={data.expectations.items}
                  initialIds={data.expectations.selected}
                  available={data.expectations.available}
                  suggestedIds={data.expectations.suggested}
                />
              </section>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3">
      {justSaved ? (
        <p role="status" className="text-success text-sm font-medium">
          Évaluation enregistrée.
        </p>
      ) : null}
      <PageHeader
        title={assessment.title}
        status={
          data.summary.publishedCount > 0 ? (
            <Status state="published">Publiée</Status>
          ) : (
            <Status state={ready ? "ready" : "todo"}>
              {ready ? "Sujet prêt" : "Sujet à compléter"}
            </Status>
          )
        }
        meta={meta.join(" · ")}
        primary={
          stage === "present"
            ? presentAction
            : { id: "ev-main", label: primary.label, href: primary.href }
        }
        secondary={[
          sideAction,
          stage === "prepare" ? null : { id: "ev-edit", label: "Modifier", href: `${base}/edit` },
        ]}
        more={[
          ready && blocks.subject && stage !== "present" ? presentAction : null,
          quizInMenu ? { id: "ev-qcm", label: "QCM en ligne", href: `${base}/quiz` } : null,
          assessment.grading_grid && ready
            ? {
                id: "ev-pdfgrid",
                element: (
                  <DownloadButton href={`${api}/grid`} doneLabel="Grille téléchargée.">
                    Grille pour les étudiant·es (PDF)
                  </DownloadButton>
                ),
              }
            : null,
          data.hasGrades
            ? {
                id: "ev-pdfclass",
                element: (
                  <DownloadButton href={`${api}/results`} doneLabel="Résultats téléchargés.">
                    PDF de toute la classe
                  </DownloadButton>
                ),
              }
            : null,
          data.hasGrades
            ? { id: "ev-mail", label: "Envoyer les résultats par e-mail", href: `${base}/results` }
            : null,
          {
            id: "ev-schoolgrade",
            label: "Créer la note de l’école",
            href: `/modules/${id}/assessments/add`,
          },
          {
            id: "ev-del",
            danger: true,
            element: <DeleteAssessmentButton moduleId={id} assessmentId={assessmentId} />,
          },
        ]}
      />

      {related.copiedFrom ? (
        assessment.needs_review ? (
          <Notice level="warning" title="Reprise : à relire">
            Copiée de « {related.copiedFrom.title} » ({related.copiedFrom.module.name}). Le sujet et
            « Ce qui est évalué » parlent peut-être encore de l’autre module.{" "}
            <Link href={`${base}/edit`} className="underline underline-offset-2">
              Relire et enregistrer
            </Link>
          </Notice>
        ) : (
          <p className="text-muted-foreground text-[0.8125rem]">
            Copiée de{" "}
            <Link
              href={`/modules/${related.copiedFrom.module_id}/assessments/${related.copiedFrom.id}`}
              className="underline underline-offset-2"
            >
              {related.copiedFrom.title}
            </Link>{" "}
            ({related.copiedFrom.module.name}).
          </p>
        )
      ) : null}
      {related.original ? (
        <p className="text-muted-foreground text-[0.8125rem]">
          Rattrapage de{" "}
          <Link
            href={`/modules/${id}/assessments/${related.original.id}`}
            className="underline underline-offset-2"
          >
            {related.original.title}
          </Link>{" "}
          pour {[...data.people.values()].join(", ") || "personne pour l’instant"}. Sa note remplace
          l’absence excusée.
        </p>
      ) : null}

      <RepublishNotice moduleId={id} assessmentId={assessmentId} names={data.changed} />
      <IncompletePublishedWarning
        moduleId={id}
        assessmentId={assessmentId}
        copies={data.incompletePublished}
      />
      {data.unseenCount > 0 ? (
        <Notice
          level="info"
          title={`${data.unseenCount} nouveau${data.unseenCount > 1 ? "x rendus" : " rendu"}.`}
        >
          Ce message disparaît une fois vu.
        </Notice>
      ) : null}
      <MarkDepositsSeen assessmentId={assessmentId} active={data.unseenCount > 0} />
      {data.withoutSpace.length > 0 ? (
        <Notice
          level="warning"
          title={`${data.withoutSpace.length} étudiant·e${data.withoutSpace.length > 1 ? "s" : ""} sans espace actif`}
        >
          {data.withoutSpace.slice(0, 4).join(", ")}
          {data.withoutSpace.length > 4 ? "…" : ""} : leur note n’apparaîtra pas dans un espace. Les
          liens se créent dans Espace étudiant·es.
        </Notice>
      ) : null}

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_21.25rem]">
        <div className="min-w-0">
          <ObjectTabs label="Parties de l’évaluation" actionId="ev-tabs" tabs={tabs} />
        </div>
        <AssessmentSummary
          data={data.summary}
          rattrapagesHref={`/modules/${id}/rattrapages`}
          hyperplanningHref={data.summary.publishedCount > 0 ? `${api}/hyperplanning` : null}
        />
      </div>
    </div>
  );
}
