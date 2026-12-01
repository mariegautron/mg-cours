import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";

import { AssessmentTable } from "@/components/assessments/assessment-table";
import { Status } from "@/components/dashboard/pill";
import { EmptyState } from "@/components/empty-state";
import { LogoMark } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { KpiBand } from "@/components/ui/kpi-band";
import { UrgentBand } from "@/components/ui/urgent-band";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressRing } from "@/components/ui/progress-ring";
import { loadAssessmentList } from "@/lib/assessments/list-data";
import { plannedMessage, plannedProgress, requirementLabel } from "@/lib/assessments/module-notes";
import { moduleNoteProgress, moduleStudentAverages } from "@/lib/assessments/queries";
import { getModule, getModuleCourses } from "@/lib/modules/queries";
import { getModuleProject } from "@/lib/projects/queries";
import { getResolvedRulesForModule } from "@/lib/settings/rules-queries";

export async function generateMetadata({
  params,
}: PageProps<"/modules/[id]/assessments">): Promise<Metadata> {
  const { id } = await params;
  const mod = await getModule(id);
  return { title: mod ? `Évaluations — ${mod.name}` : "Évaluations" };
}

const fmt = (n: number) =>
  n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Évaluations › Toutes : les chiffres, le projet en une ligne, puis une ligne par évaluation. */
export default async function ModuleAssessmentsPage({
  params,
}: PageProps<"/modules/[id]/assessments">) {
  const { id } = await params;
  const mod = await getModule(id);
  if (!mod) notFound();
  const [courses, project, rules, averages] = await Promise.all([
    getModuleCourses(id),
    getModuleProject(id),
    getResolvedRulesForModule(id),
    moduleStudentAverages(id),
  ]);
  const list = await loadAssessmentList(id, courses, rules.rules);
  const progress = await moduleNoteProgress(id, mod.total_hours, list.assessments);
  const planned = plannedProgress(progress.requirement, list.assessments);
  const required = progress.requirement.total;

  const evaluatedGroups = new Set(
    list.assessments.filter((a) => !a.makeup_of_id).flatMap((a) => a.groups.map((g) => g.id)),
  );
  const forgotten =
    list.assessments.length > 0 ? list.groups.filter((g) => !evaluatedGroups.has(g.id)) : [];
  const values = averages.flatMap((a) => (a.average.average === null ? [] : [a.average.average]));
  const classAverage =
    values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

  return (
    <div className="space-y-3">
      <PageHeader
        title="Évaluations"
        meta={
          <>
            <strong>{mod.total_hours} h</strong> de cours · <strong>{required}</strong> note
            {required > 1 ? "s" : ""} exigée{required > 1 ? "s" : ""}
            {requirementLabel(mod.total_hours, progress).includes("à confirmer")
              ? " (volume hors palier, à confirmer)"
              : ""}{" "}
            · {plannedMessage(planned)}
          </>
        }
        primary={{
          id: "e-add",
          label: "Ajouter une évaluation",
          href: `/modules/${id}/assessments/add`,
          icon: <Plus aria-hidden />,
        }}
        help={
          <p data-action="e-help">
            Le projet fil rouge porte le brief et le contexte ; chaque évaluation porte ses attendus
            et sa grille, et un point d’étape (noté ou non) fait le point avec les groupes.
          </p>
        }
      />

      <UrgentBand
        items={[
          ...list.rows
            .filter((r) => r.stage === "correct" && r.waiting > 0)
            .map((r) => ({
              key: `correct-${r.id}`,
              level: "warn" as const,
              text: r.ungraded
                ? `${r.title} : ${r.waiting} retour${r.waiting > 1 ? "s" : ""} à finir`
                : `${r.title} : ${r.waiting} copie${r.waiting > 1 ? "s" : ""} à corriger`,
              action: { id: "e-correct", label: r.action.label, href: r.action.href },
            })),
          ...(rules.isDefault
            ? [
                {
                  key: "school",
                  level: "warn" as const,
                  text: "École non choisie",
                  detail: "Les règles par défaut s’appliquent.",
                  action: {
                    id: "e-school",
                    label: "Choisir l’école",
                    href: `/modules/${id}/edit`,
                  },
                },
              ]
            : []),
          ...forgotten.map((g) => ({
            key: `group-${g.id}`,
            level: "warn" as const,
            text: `${/^groupe\b/i.test(g.name) ? g.name : `Groupe ${g.name}`} n’est évalué nulle part`,
            detail: "Coche-le dans une évaluation (« Modifier »).",
            action: {
              id: "e-group",
              label: "Voir le groupe",
              href: `/modules/${id}/groups/${g.id}`,
            },
          })),
        ]}
      />

      <div className="ultra:grid-cols-[minmax(0,1fr)_30rem] grid grid-cols-[minmax(0,1fr)] items-start gap-3">
        <div className="ultra:order-last min-w-0 space-y-3">
          <KpiBand
            compact
            label="Chiffres des évaluations"
            items={[
              {
                label: "notes prévues",
                value: `${planned.planned} / ${planned.required}`,
                visual: (
                  <ProgressRing value={planned.planned} max={planned.required} tone="ready" />
                ),
              },
              {
                label: list.published > 1 ? "évaluations publiées" : "évaluation publiée",
                value: `${list.published} / ${required}`,
                visual: <ProgressRing value={list.published} max={required} tone="published" />,
              },
              {
                label: list.toCorrect.remaining > 1 ? "copies à corriger" : "copie à corriger",
                value: (
                  <span
                    className={list.toCorrect.remaining > 0 ? "text-status-todo-fg" : undefined}
                  >
                    {list.toCorrect.remaining}
                  </span>
                ),
                visual: (
                  <ProgressRing
                    value={
                      list.toCorrect.total === 0
                        ? 1
                        : list.toCorrect.total - list.toCorrect.remaining
                    }
                    max={list.toCorrect.total || 1}
                    tone={list.toCorrect.remaining > 0 ? "todo" : "ready"}
                  />
                ),
              },
              {
                label: progress.satisfied ? "moyenne de la classe" : "moyenne provisoire",
                value: classAverage === null ? "–" : fmt(classAverage),
                visual: <LogoMark className="size-8.5 shrink-0" />,
              },
            ]}
          />

          <section
            aria-labelledby="proj"
            className="bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-2.5"
          >
            <span className="text-muted-foreground-2 text-xs">Projet fil rouge</span>
            <h2 id="proj" className="text-sm font-medium">
              {project ? project.title : "Pas encore de projet"}
            </h2>
            {project ? (
              <Status state={project.brief_md.trim() ? "ready" : "todo"}>
                {project.brief_md.trim() ? "Brief prêt" : "Brief à rédiger"}
              </Status>
            ) : null}
            <Button asChild variant="secondary" className="ml-auto" data-action="p-brief">
              <Link href={`/modules/${id}/project`}>
                {project ? "Modifier le brief" : "Créer le projet"}
              </Link>
            </Button>
          </section>
        </div>
        <div className="min-w-0">
          {list.rows.length === 0 ? (
            <EmptyState
              title="Pas encore d’évaluation"
              description={
                project
                  ? "Le projet fil rouge existe : ajoute ses évaluations et ses points d’étape."
                  : "Commence par le projet fil rouge, ou ajoute directement une évaluation."
              }
            />
          ) : (
            <AssessmentTable moduleId={id} rows={list.rows} />
          )}
        </div>
      </div>
    </div>
  );
}
