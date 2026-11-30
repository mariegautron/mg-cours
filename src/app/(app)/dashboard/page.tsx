import type { Metadata } from "next";

import {
  NextSessionCard,
  NoSessionCard,
  RunningModules,
  TodoTile,
  ToCorrectTile,
  WeekTile,
} from "@/components/dashboard/today-view";
import { MargotBubble } from "@/components/margot-bubble";
import { PageHeader } from "@/components/ui/page-header";
import { getDashboardData } from "@/lib/dashboard/page-data";
import { formatSessionDay } from "@/lib/dashboard/today";

export const metadata: Metadata = { title: "Aujourd’hui" };

/** Aujourd'hui : la prochaine séance, les copies, la semaine, ce qu'il y a à faire, les modules. */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const passwordChanged = (await searchParams).password === "changed";
  const data = await getDashboardData();
  const day = formatSessionDay(data.today);

  return (
    <div className="space-y-3.5">
      {passwordChanged ? (
        <p role="status" className="text-success text-sm font-semibold">
          Mot de passe changé. Tu es connectée.
        </p>
      ) : null}
      <PageHeader
        title={data.firstName ? `Bonjour ${data.firstName}` : "Bonjour"}
        meta={day.charAt(0).toLocaleUpperCase("fr") + day.slice(1)}
      >
        {data.hasModules ? (
          <MargotBubble mood={data.todos.length === 0 ? "happy" : "thinking"}>
            {data.margot.map((s, i) =>
              s.strong ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>,
            )}
          </MargotBubble>
        ) : null}
      </PageHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-12">
        {data.hero ? (
          <NextSessionCard hero={data.hero} today={data.today} now={data.now} />
        ) : (
          <NoSessionCard hasModules={data.hasModules} />
        )}
        <ToCorrectTile items={data.toCorrect} />
        <WeekTile days={data.days} nextWeek={data.nextWeek} />
        <TodoTile todos={data.todos} />
        <RunningModules modules={data.modules} />
      </div>
    </div>
  );
}
