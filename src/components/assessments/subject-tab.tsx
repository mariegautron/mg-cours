import Link from "next/link";
import { Download } from "lucide-react";

import { DayJBlock } from "@/components/assessments/day-j-block";
import { ExamKindForm } from "@/components/assessments/exam-kind-form";
import { SubjectStatusBadge } from "@/components/assessments/subject-status-badge";
import { SubmitSettings } from "@/components/assessments/submit-settings";
import { WhereToSubmit } from "@/components/assessments/where-to-submit";
import { Pill } from "@/components/dashboard/pill";
import { Markdown } from "@/components/markdown";
import type { DayJ } from "@/lib/assessments/day-j";
import { submitModeOf } from "@/lib/assessments/day-j";
import { examKindOf, individualFrame, parseSubjectVersions } from "@/lib/assessments/exam-kind";
import { assessmentFileUrl } from "@/lib/assessments/files";
import type { kindBlocks } from "@/lib/assessments/kind";
import { frameStatus } from "@/lib/assessments/module-overview";
import type { AssessmentDetail } from "@/lib/assessments/queries";
import { formatNumber } from "@/lib/assessments/scoring";
import { subjectSections } from "@/lib/assessments/subject";
import { parseResourceFiles } from "@/lib/resources/files";

const CARD = "bg-card rounded-xl border p-4";
const blank = (v: string | null) => !v?.trim();

/** Résumé d'un texte en Markdown, sur une ligne. */
const plain = (text: string) =>
  text
    .replace(/[#>*_`]+/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

interface SubjectTabProps {
  moduleId: string;
  assessment: AssessmentDetail;
  blocks: ReturnType<typeof kindBlocks>;
  dayJ: DayJ;
  coefficient: number;
  course: { number: number; title: string; date: string | null } | null;
  isSchoolGrade: boolean;
}

/** Cadre donné aux étudiant·es : ce qui est renseigné, ce qui manque, et où rendre. */
function FrameCard({ moduleId, assessment, coefficient, course }: SubjectTabProps) {
  const a = assessment;
  const kind = examKindOf(a);
  const inApp = submitModeOf(a) === "app";
  const hasDate = !!a.date || !!course?.date;
  const base = frameStatus({
    hasDate,
    whereOk: ["qcm", "oral", "in_class"].includes(kind) || inApp || !blank(a.where_to_submit),
    objective: a.objective,
    subject: a.subject,
    deliverableMd: a.deliverable_md,
    evaluatedMd: a.evaluated_md,
    isOral: a.project_role === "oral",
    date: a.date,
    oralStartTime: a.oral_start_time,
  });
  const checks: [string, boolean][] = [
    ["Quoi", !blank(a.objective) || !blank(a.subject)],
    ["Quand", hasDate],
    ["Avec qui", a.groups.length > 0],
    [
      "À rendre",
      !blank(a.deliverable_md) && (kind !== "files" || inApp || !blank(a.where_to_submit)),
    ],
    ["Comment c’est noté", !blank(a.evaluated_md) || !!a.grading_grid],
  ];
  // « Complet » seulement si toutes les lignes du cadre sont cochées.
  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label.toLowerCase());
  const status =
    base.tone === "ok" && missing.length > 0 ? `À compléter : ${missing.join(", ")}` : base.label;
  const complete = base.tone === "ok" && missing.length === 0;
  const accepts =
    a.submit_accepts === "file" || a.submit_accepts === "link" ? a.submit_accepts : "both";
  return (
    <section aria-labelledby="ce" className={CARD}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 id="ce" className="text-sm font-semibold">
          Le cadre pour les étudiant·es
        </h2>
        <Pill tone={complete ? "ok" : "warn"} className="h-auto min-h-5.5 whitespace-normal">
          {status}
        </Pill>
      </div>
      {a.is_group_grade ? (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {checks.map(([label, ok]) => (
            <li key={label}>
              <Pill tone={ok ? "ok" : "warn"}>
                {label}
                <span className="sr-only"> : {ok ? "renseigné" : "à renseigner"}</span>
              </Pill>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mb-2">
          {individualFrame({
            kind,
            mode: inApp ? "app" : "manual",
            courseNumber: course?.number ?? null,
            date: a.date,
            deliverable: a.deliverable_md,
            evaluated: a.evaluated_md,
            maxScore: a.maxScore,
            coefficient,
            whereToSubmit: a.where_to_submit,
            hasGrid: !!a.grading_grid,
          }).map((line) => (
            <li
              key={line.label}
              className="border-hairline flex flex-wrap items-start gap-3 border-t py-2 text-sm"
            >
              <strong className="w-36 flex-none font-medium">{line.label}</strong>
              <span className="text-muted-foreground line-clamp-2 min-w-0 flex-1">
                {line.text ? plain(line.text) : "À renseigner."}
              </span>
              {line.filled ? null : <Pill tone="warn">À renseigner</Pill>}
            </li>
          ))}
        </ul>
      )}
      {course ? (
        <p className="text-muted-foreground text-sm">
          Séance {course.number} · {course.title}
        </p>
      ) : null}
      <WhereToSubmit moduleId={moduleId} assessmentId={a.id} initial={a.where_to_submit ?? ""} />
      <SubmitSettings
        moduleId={moduleId}
        assessmentId={a.id}
        mode={inApp ? "app" : "elsewhere"}
        accepts={accepts}
        hasDeadline={hasDate}
      />
    </section>
  );
}

/** Onglet « Sujet » : son état, ce qui manque pour le jour J, le texte et le cadre. */
export function SubjectTab(props: SubjectTabProps) {
  const { moduleId, assessment, blocks, dayJ, coefficient, isSchoolGrade } = props;
  const base = `/modules/${moduleId}/assessments/${assessment.id}`;
  const parts = subjectSections(assessment);
  const files = parseResourceFiles(assessment.files);

  if (isSchoolGrade)
    return (
      <section aria-labelledby="ng" className={`${CARD} space-y-2`}>
        <h2 id="ng" className="text-sm font-semibold">
          Note de l’école
        </h2>
        <p className="text-sm">
          Coefficient imposé par l’école : <strong>×{coefficient}</strong>. Note sur{" "}
          {formatNumber(assessment.maxScore)}, saisie directement, sans sujet ni grille.
        </p>
      </section>
    );

  return (
    <>
      {!assessment.makeup_of_id && blocks.dayJ ? (
        <section aria-label="Avant le jour J" className={CARD}>
          <div className="flex flex-wrap items-center gap-2 text-sm" data-action="ev-status">
            <span className="text-muted-foreground">État du sujet :</span>
            <SubjectStatusBadge
              moduleId={moduleId}
              assessmentId={assessment.id}
              title={assessment.title}
              status={assessment.prep_status}
            />
          </div>
          <DayJBlock dayJ={dayJ} titleId="dayj-top" />
        </section>
      ) : null}

      {blocks.subject ? (
        <section aria-labelledby="subject" className={`${CARD} space-y-3`}>
          <h2 id="subject" className="text-sm font-semibold">
            Sujet
          </h2>
          {parts.length === 0 && files.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucun sujet rédigé :{" "}
              <Link href={`${base}/edit`} className="underline underline-offset-2">
                ajoute l’objectif, la consigne et le rendu attendu
              </Link>
              .
            </p>
          ) : null}
          {parts.map((part) => (
            <div key={part.key}>
              <h3 className="mb-1 text-sm font-semibold">{part.heading}</h3>
              {part.markdown ? <Markdown source={part.text} /> : <p>{part.text}</p>}
            </div>
          ))}
          {files.length > 0 ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Fichiers joints</h3>
              <ul className="text-sm">
                {files.map((f) => (
                  <li key={f.path}>
                    <a
                      href={assessmentFileUrl(assessment.id, f.name)}
                      download
                      className="inline-flex min-h-11 items-center gap-1 underline underline-offset-2"
                    >
                      <Download aria-hidden className="size-4" />
                      {f.name}
                      <span className="sr-only"> (télécharger)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {blocks.dayJ ? <FrameCard {...props} /> : null}

      {!assessment.is_group_grade && blocks.examKind ? (
        <section aria-labelledby="ty" className={`${CARD} space-y-3`}>
          <h2 id="ty" className="text-sm font-semibold">
            Quelle épreuve ?
          </h2>
          <ExamKindForm
            moduleId={moduleId}
            assessmentId={assessment.id}
            available
            quizHref={`${base}/quiz`}
            typeLabel={assessment.type ?? ""}
            editHref={`${base}/edit`}
            initial={{
              kind: examKindOf(assessment),
              versions: parseSubjectVersions(assessment.subject_versions),
              makeupPrepared: !!assessment.makeup_prepared,
            }}
          />
        </section>
      ) : null}
    </>
  );
}
