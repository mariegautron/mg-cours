import { PageHeader } from "@/components/ui/page-header";
import { MainSideLayout } from "@/components/ui/layouts";
import { Fold } from "@/components/ui/fold";
import { UrgentBand } from "@/components/ui/urgent-band";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { AppreciationList } from "@/components/appreciations/appreciation-list";
import { AppreciationExport } from "@/components/appreciations/appreciation-export";
import { AppreciationPublication } from "@/components/appreciations/appreciation-publication";
import { publicationSummary } from "@/lib/appreciations/publication";
import { reviewStatus } from "@/lib/appreciations/review";
import { listPublicationRows } from "@/lib/appreciations/publication-queries";
import { appreciationStatus, hasHole, sortRows } from "@/lib/appreciations/appreciation";
import { moduleStudentAverages } from "@/lib/assessments/queries";
import { listAppreciations } from "@/lib/appreciations/queries";
import { getModule } from "@/lib/modules/queries";
import { getSchoolRulesForModule } from "@/lib/settings/rules-queries";
import { notebookStudents } from "@/lib/notebook/notebook";
import { listModuleGroups } from "@/lib/students/queries";

export const metadata: Metadata = { title: "Appréciations" };

/** Appréciations à saisir dans Hyperplanning, écrites à la main (US-149a). */
export default async function AppreciationsPage({
  params,
}: PageProps<"/modules/[id]/appreciations">) {
  const { id } = await params;
  const [mod, groups, appreciations, averages, rules] = await Promise.all([
    getModule(id),
    listModuleGroups(id),
    listAppreciations(id),
    moduleStudentAverages(id),
    getSchoolRulesForModule(id),
  ]);
  if (!mod) notFound();

  const students = notebookStudents(groups);
  // `null` tant que la base n'a pas les colonnes de publication : le bloc est alors masqué.
  const publicationRows = await listPublicationRows(id);
  const publication = publicationRows ? publicationSummary(publicationRows) : null;
  const nameOf = new Map(students.map((s) => [s.id, `${s.first_name} ${s.last_name}`]));
  const averageOf = new Map(averages.map((a) => [a.student.id, a.average.average]));

  const rows = students.map((s) => ({
    studentId: s.id,
    firstName: s.first_name,
    lastName: s.last_name,
    // Un gabarit avec un trou à compléter n'est jamais exporté.
    text: hasHole(appreciations.byStudent.get(s.id) ?? "")
      ? ""
      : (appreciations.byStudent.get(s.id) ?? ""),
  }));
  const tooLong = rows.filter(
    (r) => appreciationStatus(r.text, rules.appreciationMax) === "too_long",
  ).length;
  const notValidated = sortRows(
    students
      .filter((s) => reviewStatus(appreciations.rows.get(s.id)) !== "validated")
      .map((s) => ({ id: s.id, firstName: s.first_name, lastName: s.last_name })),
  ).map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` }));
  const written = rows.filter((r) => r.text.trim() !== "").length;
  const toReport = students.filter((s) => {
    const row = rows.find((r) => r.studentId === s.id);
    return !!row?.text.trim() && row.text !== (appreciations.reported.get(s.id) ?? null);
  }).length;
  const nextId = sortRows(rows).find((r) => r.text.trim() === "")?.studentId ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Appréciations"
        meta={
          <>
            <strong>{written}</strong> écrite{written > 1 ? "s" : ""} ·{" "}
            <strong>{students.length - notValidated.length}</strong> validée
            {students.length - notValidated.length > 1 ? "s" : ""} sur {students.length}
          </>
        }
        primary={
          nextId
            ? {
                id: "ap-next",
                label: "Rédiger la suivante",
                href: `/modules/${id}/appreciations/${nextId}`,
              }
            : null
        }
        more={[
          {
            id: "ap-form",
            label: "Mes formulations",
            href: `/assessments/comments?type=appreciation&retour=${encodeURIComponent(`/modules/${id}/appreciations`)}`,
          },
        ]}
      />

      {students.length === 0 ? (
        <EmptyState
          title="Personne dans ce module"
          description="Ajoute des étudiant·es aux groupes du module pour écrire leurs appréciations."
          actions={[{ label: "Voir les groupes", href: `/modules/${id}/groups` }]}
        />
      ) : (
        <>
          <UrgentBand
            items={
              toReport > 0
                ? [
                    {
                      key: "report",
                      level: "warn",
                      text: `${toReport} appréciation${toReport > 1 ? "s" : ""} à reporter dans Hyperplanning`,
                      action: { id: "ap-report", label: "Reporter", href: "#ex" },
                    },
                  ]
                : []
            }
          />
          <MainSideLayout
            side={
              <>
                <section aria-label="Avancement" className="bg-card rounded-xl border p-5">
                  <p className="title-display text-2xl">
                    {written} / {students.length}
                  </p>
                  <p className="text-muted-foreground text-[0.8125rem]">rédigées</p>
                </section>
                <section
                  aria-labelledby="ex"
                  className="bg-primary/10 space-y-2 rounded-xl border p-5"
                >
                  <h2 id="ex" className="text-sm font-semibold">
                    Reporter dans Hyperplanning
                  </h2>
                  <AppreciationExport
                    moduleId={id}
                    rows={rows}
                    tooLong={tooLong}
                    notValidated={notValidated}
                  />
                </section>
                {publication ? (
                  <section
                    aria-labelledby="pu"
                    className="bg-card space-y-2 rounded-xl border px-5 py-3"
                  >
                    <h2 id="pu" className="text-sm font-semibold">
                      Espaces étudiant·es
                    </h2>
                    <AppreciationPublication
                      moduleId={id}
                      published={publication.published}
                      notValidated={notValidated}
                      pendingNames={publication.pending
                        .flatMap((sid) => nameOf.get(sid) ?? [])
                        .sort((a, b) => a.localeCompare(b, "fr"))}
                    />
                  </section>
                ) : null}
                <Fold title="Comment les rédiger" hint={`${rules.appreciationMax} caractères`}>
                  <p className="text-muted-foreground text-sm">
                    {mod.school ? (
                      <>
                        Longueur maximale pour {mod.school.name} (celle du champ d’Hyperplanning)
                        :{" "}
                      </>
                    ) : (
                      <>Limite par défaut : </>
                    )}
                    <strong className="text-foreground">{rules.appreciationMax} caractères</strong>.{" "}
                    {mod.school ? (
                      <Link
                        href={`/settings?retour=${encodeURIComponent(`/modules/${id}/appreciations`)}#rules-${mod.school.id}`}
                        className="underline underline-offset-2"
                      >
                        Changer cette limite pour {mod.school.name}
                      </Link>
                    ) : (
                      <Link href={`/modules/${id}/edit`} className="underline underline-offset-2">
                        Choisir l’école du module
                      </Link>
                    )}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Un point fort, un axe de progrès, un encouragement. Au « tu ».
                  </p>
                </Fold>
              </>
            }
          >
            <section
              aria-labelledby="ap"
              className="bg-card min-w-0 space-y-1 rounded-xl border p-5"
            >
              <h2 id="ap" className="sr-only text-sm font-semibold">
                Appréciations par personne
              </h2>
              <AppreciationList
                moduleId={id}
                max={rules.appreciationMax}
                rows={sortRows(
                  students.map((s) => ({
                    studentId: s.id,
                    firstName: s.first_name,
                    lastName: s.last_name,
                    text: appreciations.byStudent.get(s.id) ?? "",
                    reportedText: appreciations.reported.get(s.id) ?? null,
                    average: averageOf.get(s.id) ?? null,
                    review: reviewStatus(appreciations.rows.get(s.id)),
                    modifiedAfterValidation: !!appreciations.rows.get(s.id)
                      ?.modified_after_validation_at,
                  })),
                )}
              />
            </section>
          </MainSideLayout>
        </>
      )}
    </div>
  );
}
