import { ObjectTabs } from "@/components/assessments/object-tabs";
import { StudentLinksPanel } from "@/components/modules/student-links-panel";
import { PageHeader } from "@/components/ui/page-header";
import { Status } from "@/components/dashboard/pill";
import { OpenInWindowButton } from "@/components/present/open-in-window-button";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FriseProjected, FriseStudent } from "@/components/modules/frise-view";
import { ShareLinkPanel } from "@/components/modules/share-link-panel";
import { listModuleAssessments } from "@/lib/assessments/queries";
import { canPresent, subjectSections } from "@/lib/assessments/subject";
import { loadEspace } from "@/lib/modules/espace-queries";
import { notebookStudents } from "@/lib/notebook/notebook";
import { listModuleGroups } from "@/lib/students/queries";
import { getShareLinkInfo, getStudentLinkInfo, loadFrise } from "@/lib/modules/frise-queries";

export const metadata: Metadata = { title: "Espace étudiant·es" };

export default async function FrisePage({ params }: PageProps<"/modules/[id]/frise">) {
  const { id } = await params;
  const [frise, share, espace, groups, assessments] = await Promise.all([
    loadFrise(id),
    getShareLinkInfo(id),
    loadEspace(id),
    listModuleGroups(id),
    listModuleAssessments(id),
  ]);
  const studentLinks = await getStudentLinkInfo(id, notebookStudents(groups));
  if (!frise) notFound();
  const today = new Date().toISOString().slice(0, 10);
  const card = "bg-card rounded-xl border p-5 shadow-sm";

  return (
    <div className="mx-auto max-w-[112rem] space-y-5">
      <PageHeader
        title="Espace étudiant·es"
        status={
          <Status state={!share.active ? "idle" : share.active.stale ? "todo" : "published"}>
            {!share.active ? "Pas publié" : share.active.stale ? "À mettre à jour" : "À jour"}
          </Status>
        }
        meta={
          <>
            {share.active
              ? `Publié le ${new Date(share.active.publishedAt).toLocaleDateString("fr-FR")} · `
              : ""}
            <strong>{studentLinks.active}</strong> lien{studentLinks.active > 1 ? "s" : ""} actif
            {studentLinks.active > 1 ? "s" : ""}
          </>
        }
        primary={
          share.active && !share.active.stale
            ? null
            : {
                id: "sp-pub",
                label: share.active ? "Mettre à jour" : "Publier pour les étudiant·es",
                href: "#share",
              }
        }
        secondary={[
          {
            id: "sp-proj",
            element: (
              <OpenInWindowButton href={`/present/modules/${id}/frise`} variant="secondary">
                Projeter la frise
              </OpenInWindowButton>
            ),
          },
          {
            id: "sp-as",
            label: "Voir comme un·e étudiant·e",
            href: `/modules/${id}/apercu`,
            newTab: true,
          },
        ]}
      />

      <ObjectTabs
        label="Parties de l’espace étudiant·es"
        actionId="sp-tabs"
        tabs={[
          {
            key: "contenu",
            label: "Ce qu’ils voient",
            content: (
              <>
                {" "}
                <section aria-labelledby="frise-titre" className={card}>
                  <h2 id="frise-titre" className="mb-3 text-sm font-semibold">
                    La frise du module
                  </h2>
                  <FriseProjected frise={frise} embedded />
                </section>
                <div className="flex flex-wrap items-start gap-5 lg:flex-nowrap">
                  <div className="w-full min-w-0 flex-1 lg:basis-0">
                    <ShareLinkPanel
                      moduleId={id}
                      available={share.available}
                      active={share.active}
                      evaluationList={assessments
                        .filter((a) => !a.makeup_of_id)
                        .map((a) => ({
                          id: a.id,
                          title: a.title,
                          included: canPresent(a.prep_status),
                          canMarkReady: !canPresent(a.prep_status) && subjectSections(a).length > 0,
                          reason: !canPresent(a.prep_status)
                            ? subjectSections(a).length > 0
                              ? "sujet rédigé mais au statut « À construire »"
                              : "sujet à rédiger"
                            : !a.date && !a.course_id
                              ? "date à renseigner (visible quand même)"
                              : null,
                          href: `/modules/${id}/assessments/${a.id}`,
                        }))}
                      counts={{
                        brief: !!espace.brief,
                        evaluations: espace.evaluations.length,
                        grids: espace.evaluations.filter((e) => e.grid).length,
                        resources: espace.courses.reduce((n, c) => n + c.resources.length, 0),
                      }}
                    />
                  </div>
                  <section
                    aria-labelledby="etu"
                    className={`${card} w-full min-w-0 lg:w-[26rem] lg:flex-none`}
                  >
                    <h2 id="etu" className="mb-1 text-sm font-semibold">
                      Ce que voient les étudiant·es
                    </h2>
                    <p className="text-muted-foreground mb-3 text-sm">
                      La page du lien, sur un téléphone : l’état au moment où tu crées le lien.
                    </p>
                    <div className="bg-background rounded-xl border p-4">
                      <FriseStudent frise={frise} today={today} embedded />
                    </div>
                  </section>
                </div>
              </>
            ),
          },
          {
            key: "liens",
            label: "Liens et accès",
            content: (
              <section aria-label="Liens et accès" className={card}>
                <StudentLinksPanel
                  moduleId={id}
                  available={studentLinks.available}
                  students={studentLinks.students}
                  active={studentLinks.active}
                  rows={studentLinks.rows}
                />
              </section>
            ),
          },
        ]}
      />
    </div>
  );
}
