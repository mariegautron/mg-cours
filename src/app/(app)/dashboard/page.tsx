import type { Metadata } from "next";

import {
  NextSessionCard,
  NoSessionCard,
  TodoTile,
  WeekTile,
} from "@/components/dashboard/today-view";
import { MargotBubble } from "@/components/margot-bubble";
import { MainSideLayout } from "@/components/ui/layouts";
import { PageHeader } from "@/components/ui/page-header";
import { UrgentBand } from "@/components/ui/urgent-band";
import { getDashboardData } from "@/lib/dashboard/page-data";
import { todayFocus } from "@/lib/dashboard/focus";
import { formatSessionDay } from "@/lib/dashboard/today";

export const metadata: Metadata = { title: "Aujourd’hui" };

/** Aujourd'hui : les retards, la prochaine séance, ce qu'il y a à faire, et la semaine sur le côté. */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const passwordChanged = (await searchParams).password === "changed";
  const data = await getDashboardData();
  const day = formatSessionDay(data.today);
  const focus = todayFocus(data);

  return (
    <div className="space-y-3.5">
      {passwordChanged ? (
        <p role="status" className="text-success text-sm font-semibold">
          Mot de passe changé. Tu es connectée.
        </p>
      ) : null}
      <PageHeader
        title={data.firstName ? `Bonjour ${data.firstName}` : "Bonjour"}
        primary={focus.primary}
        meta={day.charAt(0).toLocaleUpperCase("fr") + day.slice(1)}
      >
        {data.hasModules && !focus.urgent ? (
          <MargotBubble>
            {data.margot.map((s, i) =>
              s.strong ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>,
            )}
          </MargotBubble>
        ) : null}
      </PageHeader>
      <UrgentBand items={focus.late} />
      <MainSideLayout split side={<WeekTile days={data.days} nextWeek={data.nextWeek} />}>
        {data.hero ? (
          <NextSessionCard hero={data.hero} today={data.today} now={data.now} />
        ) : (
          <NoSessionCard hasModules={data.hasModules} />
        )}
        <TodoTile todos={focus.todos} />
      </MainSideLayout>
    </div>
  );
}
