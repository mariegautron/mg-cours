import Link from "next/link";

import { Status } from "@/components/dashboard/pill";
import { formatTimeRange } from "@/lib/modules/course-duration";
import { nextSessionId, sessionState, type PlanSession } from "@/lib/modules/session-plan";
import { frDate } from "@/lib/fr-time";
import { cn } from "@/lib/utils";

export interface LinkedAssessment {
  id: string;
  title: string;
  course_id: string | null;
}

/** Évaluations rattachées à une séance, en pastilles cliquables. */
export function AssessmentChips({
  moduleId,
  assessments,
}: {
  moduleId: string;
  assessments: readonly LinkedAssessment[];
}) {
  if (assessments.length === 0) return null;
  return (
    <ul aria-label="Évaluations" className="flex flex-wrap gap-1">
      {assessments.map((a) => (
        <li key={a.id} className="max-w-full">
          <Link
            href={`/modules/${moduleId}/assessments/${a.id}`}
            data-action="s-eval"
            className="bg-muted hover:text-primary relative block truncate rounded-sm px-1.5 py-0.5 text-[0.8125rem]"
          >
            {a.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Frise des séances : une carte par séance, la prochaine cerclée de lavande. */
export function SessionStrip({
  moduleId,
  courses,
  assessments,
  today,
}: {
  moduleId: string;
  courses: readonly (PlanSession & { title: string })[];
  assessments: readonly LinkedAssessment[];
  today: string;
}) {
  const nextId = nextSessionId(courses, today);
  return (
    <ol
      className={cn(
        "grid gap-2.5",
        courses.length > 6
          ? "ultra:auto-cols-auto ultra:grid-flow-row ultra:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] ultra:overflow-visible auto-cols-[14rem] grid-flow-col overflow-x-auto p-0.5"
          : "wide:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] sm:grid-cols-2 xl:grid-cols-4",
      )}
    >
      {courses.map((c, i) => {
        const { state, label } = sessionState(c);
        const time = formatTimeRange(c.start_time, c.end_time);
        return (
          <li
            key={c.id}
            className={cn(
              "bg-inset-card min-w-0 space-y-1.5 rounded-xl border p-3",
              c.id === nextId && "border-primary",
            )}
          >
            <Status state={state}>{label}</Status>
            <Link
              href={`/modules/${moduleId}/courses/${c.id}`}
              data-action="w-session"
              className="block text-sm font-medium break-words hover:underline"
            >
              {i + 1} · {c.title}
            </Link>
            <p className="text-muted-foreground text-[0.8125rem]">
              {c.id === nextId ? <span className="sr-only">Prochaine séance : </span> : null}
              {c.session_date
                ? frDate(`${c.session_date}T12:00:00`, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })
                : "Date à fixer"}
              {time ? ` · ${time}` : ""}
            </p>
            <AssessmentChips
              moduleId={moduleId}
              assessments={assessments.filter((a) => a.course_id === c.id)}
            />
          </li>
        );
      })}
    </ol>
  );
}
