import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { PageHeader, type HeaderAction } from "@/components/ui/page-header";
import { PruneEmptySessions } from "@/components/modules/prune-empty-sessions";
import { SessionList } from "@/components/modules/session-list";
import { checkPlannedHours, totalPlannedHours } from "@/lib/modules/course-duration";
import { listEmptySessions } from "@/lib/modules/empty-sessions-queries";
import { getModule, getModuleCourses } from "@/lib/modules/queries";

export const metadata: Metadata = { title: "Séances" };

const add = (moduleId: string): HeaderAction => ({
  id: "s-add",
  label: "Ajouter une séance",
  href: `/modules/${moduleId}/courses/new`,
});

const reuse = (moduleId: string): HeaderAction => ({
  id: "s-other",
  label: "Reprendre d’un autre module",
  href: `/modules/${moduleId}/import-courses`,
});

/**
 * Séances › Liste (lot N2) : toutes les séances du module en pleine largeur, avec statut et date.
 * Plus de redirection automatique vers la séance du jour : Aujourd'hui garde son bouton direct.
 */
export default async function ModuleCoursesPage({ params }: PageProps<"/modules/[id]/courses">) {
  const { id } = await params;
  const [mod, courses] = await Promise.all([getModule(id), getModuleCourses(id)]);
  if (!mod) notFound();

  if (courses.length === 0) {
    return (
      <div className="max-w-3xl space-y-4">
        <PageHeader title="Séances" primary={add(id)} secondary={[reuse(id)]} />
        <EmptyState
          title="Aucune séance"
          description="Ajoute les dates du planning pour préparer chaque séance."
        />
      </div>
    );
  }

  const emptySessions = await listEmptySessions(id);
  const hours = checkPlannedHours(totalPlannedHours(courses), mod.total_hours);
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title="Séances"
        meta={
          <>
            <strong>{courses.length}</strong> séance{courses.length > 1 ? "s" : ""} ·{" "}
            <strong>{mod.total_hours} h</strong> prévues au module
          </>
        }
        primary={add(id)}
        secondary={[reuse(id)]}
      />
      <SessionList
        layout="page"
        moduleId={id}
        courses={courses}
        currentId={null}
        totalHours={mod.total_hours}
        missing={[]}
        hoursMessage={hours.consistent || totalPlannedHours(courses) === 0 ? null : hours.message}
      />
      <div data-action="s-prune">
        <PruneEmptySessions
          moduleId={id}
          sessions={emptySessions.map((c) => ({ id: c.id, title: c.title, position: c.position }))}
        />
      </div>
    </div>
  );
}
