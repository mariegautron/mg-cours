import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ClassNotesTable } from "@/components/assessments/class-notes-table";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { buildNotesTable } from "@/lib/assessments/class-notes";
import { loadMakeupGroups } from "@/lib/assessments/makeup-queries";
import { isUngradedReview } from "@/lib/assessments/progress-review";
import { listModuleAssessments, moduleStudentAverages } from "@/lib/assessments/queries";
import { getModule } from "@/lib/modules/queries";
import { weightingSentence } from "@/lib/schools/rules";
import { getResolvedRulesForModule } from "@/lib/settings/rules-queries";

export const metadata: Metadata = { title: "Notes de la classe" };

/** Évaluations › Notes : toutes les notes de la classe et les moyennes. */
export default async function ModuleNotesPage({ params }: PageProps<"/modules/[id]/notes">) {
  const { id } = await params;
  const [mod, assessments, averages, rules, makeups] = await Promise.all([
    getModule(id),
    listModuleAssessments(id),
    moduleStudentAverages(id),
    getResolvedRulesForModule(id),
    loadMakeupGroups(id),
  ]);
  if (!mod) notFound();

  // Absence excusée pas encore rattrapée : « rattrapage en attente » sous la moyenne.
  const pending = new Set(
    makeups
      .flatMap((g) => g.rows)
      .filter((r) => r.step !== "done")
      .map((r) => r.student.id),
  );
  const statusOf = new Map(
    averages.flatMap(({ student, noted, expected, bonusEffect }) => {
      const parts = [
        pending.has(student.id)
          ? "rattrapage en attente"
          : noted < expected
            ? `provisoire : ${noted} note${noted > 1 ? "s" : ""} sur ${expected}`
            : null,
        bonusEffect !== null && bonusEffect >= 0.005
          ? `dont bonus certification +${bonusEffect.toFixed(2).replace(".", ",")}`
          : null,
      ].filter((part) => part !== null);
      return parts.length ? [[student.id, parts.join(" · ")] as const] : [];
    }),
  );
  const provisional = averages.some((a) => a.noted < a.expected);

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Notes de la classe"
        meta={
          <>
            {weightingSentence(rules)} Chaque note est ramenée sur 20 avant le calcul.
            {provisional ? " Moyennes provisoires." : ""}
          </>
        }
      />
      {averages.length === 0 ? (
        <EmptyState
          title="Pas encore de notes"
          description="Les notes apparaissent ici dès qu’il y a des étudiant·es et une évaluation."
        />
      ) : (
        <ClassNotesTable
          moduleId={id}
          statusOf={statusOf}
          table={buildNotesTable(
            assessments.filter((a) => !isUngradedReview(a)),
            averages,
            rules.rules,
          )}
        />
      )}
      {rules.isDefault ? (
        <p className="text-sm">
          Règles par défaut :{" "}
          <Link
            href={`/modules/${id}/edit`}
            data-action="e-school"
            className="underline underline-offset-2"
          >
            choisir l’école
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
