import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PlanningView } from "@/components/modules/planning-view";
import { buildPlanning } from "@/lib/modules/planning";
import { loadPlanning } from "@/lib/modules/planning-queries";

export const metadata: Metadata = { title: "Planning" };

export default async function PlanningPage({ params }: PageProps<"/modules/[id]/planning">) {
  const { id } = await params;
  const data = await loadPlanning(id);
  if (!data) notFound();
  const days = buildPlanning(data.sessions);

  return (
    <div className="mx-auto max-w-[112rem] space-y-5">
      <PageHeader title="Planning" meta="Les jours, les séances et leur déroulé heure par heure." />
      <PlanningView days={days} moduleId={id} />
    </div>
  );
}
