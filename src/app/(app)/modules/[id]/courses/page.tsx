import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { HoursBar } from "@/components/modules/hours-bar";
import { PruneEmptySessions } from "@/components/modules/prune-empty-sessions";
import { SessionTable } from "@/components/modules/session-table";
import { FullLayout } from "@/components/ui/layouts";
import { PageHeader, type HeaderAction, type MenuAction } from "@/components/ui/page-header";
import { UrgentBand } from "@/components/ui/urgent-band";
import { listModuleAssessments } from "@/lib/assessments/queries";
import { daysBetween } from "@/lib/dashboard/todo";
import { formatDuration } from "@/lib/modules/course-duration";
import { getModulePlans } from "@/lib/modules/course-plan-queries";
import { listEmptySessions } from "@/lib/modules/empty-sessions-queries";
import { todayInParis } from "@/lib/modules/next-session";
import { isOutlineSent } from "@/lib/modules/outline-sent";
import { getModule, getModuleCourses, getModuleDocuments } from "@/lib/modules/queries";
import { hoursPlan, nextSessionId } from "@/lib/modules/session-plan";
import { moduleUrgencies } from "@/lib/modules/urgency";
import { getOutline } from "@/lib/outline/queries";
import { trameStatus } from "@/lib/ynov/trame";

export const metadata: Metadata = { title: "Séances" };

/** Séances › Plan : heures du module, puis chaque séance avec son contenu et ses évaluations. */
export default async function ModuleCoursesPage({ params }: PageProps<"/modules/[id]/courses">) {
  const { id } = await params;
  const [mod, courses, assessments, documents, outline, emptySessions] = await Promise.all([
    getModule(id),
    getModuleCourses(id),
    listModuleAssessments(id),
    getModuleDocuments(id),
    getOutline(id),
    listEmptySessions(id),
  ]);
  if (!mod) notFound();

  const today = todayInParis();
  const hours = hoursPlan(courses, mod.total_hours);
  const { plans } = await getModulePlans(courses.map((c) => c.id));
  const nextId = nextSessionId(courses, today);
  const nextIndex = courses.findIndex((c) => c.id === nextId);
  const rows = courses.map((c) => {
    const order = plans.get(c.id)?.resourceOrder ?? [];
    const rank = (rid: string) => (order.includes(rid) ? order.indexOf(rid) : order.length);
    return {
      ...c,
      parts: [...c.resources].sort((x, y) => rank(x.id) - rank(y.id)).map((r) => r.title),
      toClose: !c.completion && !!c.session_date && c.session_date < today,
      daysLeft: c.id === nextId && c.session_date ? daysBetween(today, c.session_date) : null,
    };
  });

  const add: HeaderAction = {
    id: "s-add",
    label: "Ajouter une séance",
    href: `/modules/${id}/courses/new`,
  };
  const primary: HeaderAction =
    nextIndex === -1
      ? add
      : {
          id: "s-prep",
          label: `Préparer la séance ${nextIndex + 1}`,
          href: `/modules/${id}/courses/${nextId}`,
        };
  const more: (MenuAction | null)[] = [
    { id: "s-import", label: "Importer des dates", href: `/modules/${id}/schedule` },
    {
      id: "s-other",
      label: "Reprendre d’un autre module",
      href: `/modules/${id}/import-courses`,
    },
    emptySessions.length > 0
      ? {
          id: "s-prune",
          danger: true,
          element: (
            <PruneEmptySessions
              moduleId={id}
              sessions={emptySessions.map((c) => ({
                id: c.id,
                title: c.title,
                position: c.position,
              }))}
            />
          ),
        }
      : null,
  ];

  return (
    <FullLayout>
      <PageHeader
        title="Séances"
        meta={
          <>
            <strong>{courses.length}</strong> séance{courses.length > 1 ? "s" : ""} ·{" "}
            <strong>{formatDuration(hours.planned)}</strong> placées sur{" "}
            <strong>{mod.total_hours} h</strong>
          </>
        }
        primary={primary}
        secondary={primary === add ? [] : [add]}
        more={more}
      />
      <UrgentBand
        items={moduleUrgencies({
          moduleId: id,
          closed: !!(mod.archived_at || mod.finished_at),
          today,
          outline: trameStatus(
            mod.first_session_date,
            mod.iceberg_state,
            new Date(),
            isOutlineSent({ outline, documents, adminDocs: mod.admin_docs }),
          ),
          // Ici, seulement la progression et les séances : les copies sont dans Évaluations.
          toCorrect: [],
          courses,
        })}
      />
      {courses.length === 0 ? (
        <EmptyState
          title="Aucune séance"
          description="Ajoute les dates du planning pour préparer chaque séance."
        />
      ) : (
        <div className="ultra:grid-cols-[minmax(0,1fr)_30rem] grid grid-cols-[minmax(0,1fr)] items-start gap-4">
          <div className="ultra:order-last min-w-0">
            <HoursBar plan={hours} totalHours={mod.total_hours} />
          </div>
          <SessionTable moduleId={id} rows={rows} assessments={assessments} today={today} />
        </div>
      )}
    </FullLayout>
  );
}
