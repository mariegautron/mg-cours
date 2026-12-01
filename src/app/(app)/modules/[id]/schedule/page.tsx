import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { addScheduleToModule } from "@/app/(app)/modules/actions";
import { ScheduleForm } from "@/components/modules/schedule-form";
import { getModule, getModuleCourses } from "@/lib/modules/queries";

export const metadata: Metadata = { title: "Importer des dates" };

export default async function ModuleSchedulePage({ params }: PageProps<"/modules/[id]/schedule">) {
  const { id } = await params;
  const [mod, courses] = await Promise.all([getModule(id), getModuleCourses(id)]);
  if (!mod) notFound();

  return (
    <div className="page-reading space-y-6">
      <PageHeader
        title="Importer des dates"
        meta={
          courses.length
            ? `Le module a déjà ${courses.length} séance${courses.length > 1 ? "s" : ""} : les nouvelles sont numérotées à leur suite.`
            : "Le module n’a pas encore de séance."
        }
      />
      <ScheduleForm
        action={addScheduleToModule.bind(null, mod.id)}
        moduleId={mod.id}
        totalHours={mod.total_hours}
        existingCount={courses.length}
        existing={{
          name: mod.name,
          dates: {
            startDate: mod.start_date,
            firstSessionDate: mod.first_session_date,
            endDate: mod.end_date,
          },
        }}
      />
    </div>
  );
}
