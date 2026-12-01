import { frDate } from "@/lib/fr-time";
import { PageHeader } from "@/components/ui/page-header";
import { MainSideLayout } from "@/components/ui/layouts";
import { Fold } from "@/components/ui/fold";
import { UrgentBand } from "@/components/ui/urgent-band";
import type { Metadata } from "next";
import { isOutlineSent } from "@/lib/modules/outline-sent";
import Link from "next/link";

import { parisLongDateTime } from "@/lib/deposits/rules";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";

import { MoodleExports } from "@/components/modules/moodle-exports";
import { OutlineActions } from "@/components/modules/outline-actions";
import { listModuleAssessments } from "@/lib/assessments/queries";
import { getExpectationCoverageView } from "@/lib/modules/expectation-coverage-queries";
import { deadlineBanner, outlineChecks } from "@/lib/modules/outline-checks";
import {
  getModule,
  getModuleCourses,
  getModuleDocuments,
  getModuleExpectations,
} from "@/lib/modules/queries";
import { publishableText, suspectLines } from "@/lib/ynov/private-text";
import { getOutline } from "@/lib/outline/queries";
import { trameStatus } from "@/lib/ynov/trame";

export const metadata: Metadata = { title: "Progression pédagogique" };

const fr = (iso: string | Date) => frDate(iso);

/** Ce qui sera publié pour une séance : modalités, évaluation, lignes privées retirées ou suspectes. */
function publicationInfo(
  c: {
    id: string;
    animation_notes: string | null;
    assessment_notes: string | null;
    material: string | null;
  },
  assessments: { course_id: string | null }[],
) {
  const animation = publishableText(c.animation_notes);
  const note = publishableText(c.assessment_notes);
  const material = publishableText(c.material);
  const linked = assessments.some((a) => a.course_id === c.id);
  return {
    animation: animation.text || null,
    hasEvaluation: linked || note.text.length > 0,
    removedLines: animation.removed + note.removed + material.removed,
    suspectLines: [animation.text, note.text, material.text].flatMap((t) => suspectLines(t)),
  };
}

export default async function ModuleOutlinePage({ params }: PageProps<"/modules/[id]/outline">) {
  const { id } = await params;
  const [mod, documents, expectations, outline, courses, assessments] = await Promise.all([
    getModule(id),
    getModuleDocuments(id),
    getModuleExpectations(id),
    getOutline(id),
    getModuleCourses(id),
    listModuleAssessments(id),
  ]);
  if (!mod) notFound();
  // Même calcul que la page Couverture et que le PDF : séances et évaluations (pas les ressources).
  const expectationCoverage = await getExpectationCoverageView(id);

  const trame = trameStatus(
    mod.first_session_date,
    mod.iceberg_state,
    new Date(),
    isOutlineSent({ outline, documents, adminDocs: mod.admin_docs }),
  );
  const depositedOutline = documents.find((d) => d.kind === "outline_sent") ?? null;
  const banner = deadlineBanner(
    trame.level,
    trame.daysUntilDue,
    trame.dueDate ? fr(trame.dueDate) : null,
  );

  const regular = assessments.filter((a) => !a.makeup_of_id);
  const checks = outlineChecks({
    courses: courses.map((c) => ({
      position: c.position,
      title: c.title,
      sessionDate: c.session_date,
      startTime: c.start_time,
      endTime: c.end_time,
      objectives: c.learning_objectives ?? [],
      contentUpdatedAt: c.content_last_updated_at,
      ...publicationInfo(c, regular),
    })),
    moduleHours: mod.total_hours,
    assessments: { total: regular.length, linked: regular.filter((a) => a.course_id).length },
    expectations: {
      total: expectations.length,
      uncovered: expectationCoverage.summary.byNone,
      objectives: expectations.filter((e) => e.kind === "objective").length,
      units: expectations.filter((e) => e.kind === "unit").length,
    },
  });
  // Évaluation reprise d'un autre module, pas encore relue : son sujet partirait tel quel.
  const toReread = regular.filter((a) => a.needs_review);
  if (toReread.length)
    checks.push({
      key: "reprise",
      ok: false,
      title: `${toReread.length} évaluation${toReread.length > 1 ? "s" : ""} reprise${toReread.length > 1 ? "s" : ""} d’un autre module, à relire`,
      detail: toReread.map((a) => a.title).join(", "),
      to: `/assessments/${toReread[0].id}/edit`,
      toLabel: "Relire",
    });
  const todo = checks.filter((c) => !c.ok).length;

  const generatedLabel =
    outline && depositedOutline
      ? `Progression générée depuis les séances le ${fr(outline.generated_at)} (brouillon, non envoyée).`
      : outline
        ? `Générée le ${parisLongDateTime(outline.generated_at)}${outline.sent_at ? ` · envoyée le ${parisLongDateTime(outline.sent_at)}` : ""}${
            outline.validated_at ? ` · validée le ${parisLongDateTime(outline.validated_at)}` : ""
          }.`
        : null;

  // La version déposée par Marie fait foi ; sinon, celle générée depuis les séances.
  // Un document qui n'est pas un PDF ne s'affiche pas (il se téléchargerait tout seul).
  const previewHref = depositedOutline
    ? depositedOutline.mime !== "application/pdf"
      ? null
      : `/api/modules/${mod.id}/documents/${depositedOutline.id}?inline=1`
    : outline
      ? `/api/modules/${mod.id}/outline?inline=1`
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Progression pédagogique"
        meta="Vérifie que tout est prêt, génère le PDF, envoie-le à l’école, puis dis-le-moi."
        primary={
          mod.archived_at || trame.level === "sent"
            ? null
            : { id: "o-gen", label: "Générer et envoyer la progression", href: "#gen" }
        }
        more={[
          outline
            ? {
                id: "o-pdf",
                label: "Télécharger le PDF",
                href: `/api/modules/${mod.id}/outline`,
                newTab: true,
              }
            : null,
        ]}
      />
      <UrgentBand
        items={
          banner && !mod.archived_at && trame.level !== "ok"
            ? [
                {
                  key: "deadline",
                  level: trame.level === "overdue" ? "bad" : "warn",
                  text: banner.strong,
                  detail: banner.rest,
                  action:
                    trame.level === "unknown"
                      ? { id: "o-date", label: "Ajouter la date", href: `/modules/${id}/edit` }
                      : { id: "o-deadline", label: "Envoyer la progression", href: "#gen" },
                },
              ]
            : []
        }
      />
      {banner ? null : (
        <div role="status" className="border-status-ready bg-muted rounded-xl border px-4 py-3.5">
          <strong>Progression pédagogique envoyée.</strong>{" "}
          <span>
            {outline?.sent_at
              ? `Envoyée le ${fr(outline.sent_at)}. `
              : depositedOutline
                ? `PDF déposé le ${fr(depositedOutline.created_at)}. `
                : ""}
            Les rappels J-15 et J-7 sont arrêtés.
          </span>
        </div>
      )}

      <MainSideLayout
        side={
          <>
            <OutlineActions
              moduleId={mod.id}
              status={outline?.status ?? null}
              hasDepositedOutline={!!depositedOutline}
              archived={!!mod.archived_at}
              generatedLabel={generatedLabel}
              sentVersion={
                outline?.pdf_path && outline.sent_at ? parisLongDateTime(outline.sent_at) : null
              }
              deposited={
                depositedOutline
                  ? { id: depositedOutline.id, date: fr(depositedOutline.created_at) }
                  : null
              }
            />
            <MoodleExports moduleId={mod.id} />
            <section aria-labelledby="ver" className="bg-card rounded-xl border p-4">
              <h2 id="ver" className="mb-1 text-sm font-semibold">
                Avant de générer
              </h2>
              <p className="text-muted-foreground mb-2 text-sm">
                {todo === 0
                  ? "Tout est prêt."
                  : `${todo} point${todo > 1 ? "s" : ""} à voir : rien ne t’empêche de générer quand même.`}
              </p>
              <p className="text-muted-foreground mb-2 text-sm">
                La progression est remise à l’école : entoure d’un <code>[privé]</code> …{" "}
                <code>[/privé]</code> ce qui doit rester pour toi dans les notes de séance. Les
                lignes qui parlent de corrigé, de résultat attendu ou de « à faire verbaliser » ne
                sont jamais publiées.
              </p>
              <ul>
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-3 border-t py-2.5">
                    <span
                      aria-hidden
                      className={`mt-0.5 flex size-6 flex-none items-center justify-center rounded-full text-[0.8125rem] font-bold ${
                        c.ok
                          ? "bg-status-ready text-status-ink"
                          : "border-status-todo text-warning border-[1.5px]"
                      }`}
                    >
                      {c.ok ? <Check className="size-3.5" strokeWidth={3} /> : "!"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <strong>{c.title}</strong>
                      <span className="sr-only">{c.ok ? " : prêt" : " : à voir"}</span>
                      {c.detail || c.to ? (
                        <div className="text-muted-foreground text-sm">
                          {c.detail}
                          {c.detail && c.to ? " · " : ""}
                          {c.to ? (
                            <Link
                              href={`/modules/${mod.id}${c.to}`}
                              className="text-primary underline underline-offset-2"
                            >
                              {c.toLabel}
                            </Link>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {outline?.pdf_path && outline.sent_at ? (
              <Fold title="Versions envoyées" hint="1">
                <a
                  href={`/api/modules/${mod.id}/outline?version=envoyee&inline=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm underline underline-offset-2"
                >
                  Voir la version envoyée le {parisLongDateTime(outline.sent_at)}
                  <span className="sr-only"> (PDF, nouvel onglet)</span>
                </a>
              </Fold>
            ) : null}
          </>
        }
      >
        <section aria-labelledby="apercu" className="bg-card rounded-xl border p-4">
          <h2 id="apercu" className="mb-3 text-sm font-semibold">
            Aperçu du PDF
          </h2>
          {previewHref ? (
            <iframe
              title="Aperçu du PDF de la progression"
              src={previewHref}
              className="h-[calc(100dvh-16rem)] min-h-120 w-full rounded-lg border"
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              {depositedOutline
                ? "Le document déposé n’est pas un PDF : télécharge-le depuis la colonne de côté."
                : "Pas encore généré : l’aperçu s’affichera ici."}
            </p>
          )}
        </section>
      </MainSideLayout>
    </div>
  );
}
