import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Status } from "@/components/dashboard/pill";
import { AssessmentChips, type LinkedAssessment } from "@/components/modules/session-strip";
import { frDate } from "@/lib/fr-time";
import { calculateDuration, formatDuration, formatTimeRange } from "@/lib/modules/course-duration";
import { nextSessionId, sessionState, type PlanSession } from "@/lib/modules/session-plan";
import { cn } from "@/lib/utils";

export interface PlanRow extends PlanSession {
  title: string;
  /** Parties du déroulé, dans l'ordre. */
  parts: readonly string[];
  /** Séance passée, pas encore clôturée. */
  toClose: boolean;
  /** Jours avant la séance (la prochaine seulement). */
  daysLeft: number | null;
}

/** Plan du module : une ligne par séance, un seul état et une seule action. */
export function SessionTable({
  moduleId,
  rows,
  assessments,
  today,
}: {
  moduleId: string;
  rows: readonly PlanRow[];
  assessments: readonly LinkedAssessment[];
  today: string;
}) {
  const nextId = nextSessionId(rows, today);
  const head = "text-muted-foreground-2 px-3 py-2 text-left text-xs font-normal first:pl-4";
  const cell = "border-hairline border-t px-3 py-2.5 align-top first:pl-4";
  return (
    <div
      role="region"
      aria-label="Séances, tableau défilable si besoin"
      tabIndex={0}
      className="bg-card focus-visible:ring-ring overflow-x-auto rounded-xl border focus-visible:ring-2 focus-visible:outline-none"
    >
      <table className="w-full text-sm">
        <caption className="sr-only">Séances du module</caption>
        <thead>
          <tr>
            {["N°", "Quand", "Contenu", "Évaluations", "État"].map((h) => (
              <th key={h} scope="col" className={head}>
                {h}
              </th>
            ))}
            <th scope="col" className={head}>
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => {
            const { state, label } = sessionState(c);
            const isNext = c.id === nextId;
            const base = `/modules/${moduleId}/courses/${c.id}`;
            const when = [
              formatTimeRange(c.start_time, c.end_time),
              formatDuration(calculateDuration(c.start_time, c.end_time)),
              isNext && c.daysLeft !== null && c.daysLeft > 0 ? `dans ${c.daysLeft} j` : "",
            ].filter(Boolean);
            const action = c.completion
              ? { label: "Revoir", href: base }
              : c.toClose
                ? { label: "Clôturer", href: `${base}/close` }
                : { label: "Préparer", href: base };
            return (
              <tr key={c.id} className={cn(isNext ? "bg-primary/8" : "hover:bg-row-hover")}>
                <td className={cell}>{i + 1}</td>
                <td className={`${cell} whitespace-nowrap`}>
                  {c.session_date
                    ? frDate(`${c.session_date}T12:00:00`, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })
                    : "Date à fixer"}
                  {isNext ? (
                    <span className="text-primary ml-2 text-xs font-semibold">
                      {c.daysLeft === 0 ? "Aujourd’hui" : "Prochaine"}
                    </span>
                  ) : null}
                  <span className="text-muted-foreground-2 block text-xs">{when.join(" · ")}</span>
                </td>
                <th scope="row" className={`${cell} min-w-64 text-left font-normal`}>
                  <Link href={base} className="font-medium underline-offset-2 hover:underline">
                    {c.title}
                  </Link>
                  {c.parts.length > 0 ? (
                    <span className="text-muted-foreground-2 block text-xs">
                      {c.parts.join(" · ")}
                    </span>
                  ) : null}
                </th>
                <td className={`${cell} max-w-72`}>
                  <AssessmentChips
                    moduleId={moduleId}
                    assessments={assessments.filter((a) => a.course_id === c.id)}
                  />
                </td>
                <td className={cell}>
                  <Status state={state}>{label}</Status>
                </td>
                <td className={`${cell} py-0 whitespace-nowrap`} data-action="s-row">
                  <Link
                    href={action.href}
                    className="text-row-action hover:text-foreground inline-flex min-h-11 items-center font-medium"
                  >
                    {action.label}
                    <span className="sr-only"> : séance {i + 1}</span>
                    <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
