import Link from "next/link";

import {
  buildTimeline,
  courseCellLabel,
  courseHeader,
  type CellKind,
  type TimelineCell,
} from "@/lib/assessments/module-overview";
import { isUngradedReview } from "@/lib/assessments/progress-review";
import type { AssessmentWithMeta } from "@/lib/assessments/queries";
import type { getModuleCourses } from "@/lib/modules/queries";
import { isSessionReady } from "@/lib/prep-status";

const CELL_STYLE: Record<CellKind, string> = {
  launch: "bg-sidebar-accent border border-featured-border font-semibold",
  work: "bg-inset-card border",
  due: "bg-sidebar-accent border border-featured-border font-semibold",
  oral: "bg-sidebar-accent border border-featured-border font-semibold",
  solo: "bg-muted border border-status-published",
};

/** Frise « où chaque évaluation tombe » : séances en colonnes, évaluations en lignes. */
export function AssessmentTimeline({
  moduleId,
  courses,
  assessments,
}: {
  moduleId: string;
  courses: Awaited<ReturnType<typeof getModuleCourses>>;
  assessments: AssessmentWithMeta[];
}) {
  const columns = courses.map((c) => ({
    id: c.id,
    title: c.title,
    date: c.session_date,
    toBuild: !isSessionReady(c),
  }));
  const rows = buildTimeline(
    columns,
    assessments
      .filter((a) => !a.makeup_of_id)
      .map((a) => ({
        id: a.id,
        title: a.title,
        courseId: a.course_id,
        role: a.project_role,
        isGroupGrade: a.is_group_grade,
        type: a.type,
        makeup: false,
        inProject: !!a.project_id,
        ungraded: isUngradedReview(a),
      })),
  );
  return (
    <div
      role="region"
      aria-label="Frise des séances et des évaluations, défilable"
      tabIndex={0}
      className="focus-visible:ring-ring overflow-x-auto rounded-md focus-visible:ring-2 focus-visible:outline-none"
    >
      <table className="w-full min-w-176 border-separate border-spacing-x-2 border-spacing-y-1.5 text-[0.8125rem]">
        <caption className="sr-only">
          Quelles séances alimentent quels rendus, évaluation par évaluation
        </caption>
        <thead>
          <tr>
            <td />
            {columns.map((c, i) => {
              const h = courseHeader(c, i + 1);
              return (
                <th
                  key={c.id}
                  scope="col"
                  className="text-muted-foreground px-1 text-center font-semibold"
                >
                  Séance {h.number}
                  <br />
                  {h.when}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className="py-1 pr-2 text-left align-middle">
              Cours
            </th>
            {columns.map((c) => {
              const l = courseCellLabel(c);
              return (
                <td
                  key={c.id}
                  className={`rounded-lg px-2 py-2 text-center ${
                    l.todo ? "text-muted-foreground border border-dashed" : "bg-muted"
                  }`}
                >
                  {l.text}
                </td>
              );
            })}
          </tr>
          {rows.map((row) => {
            const sorted: TimelineCell[] = [...row.cells].sort((a, b) => a.col - b.col);
            const cells: React.ReactNode[] = [];
            let col = 0;
            for (const cell of sorted) {
              if (cell.col > col) cells.push(<td key={`gap-${col}`} colSpan={cell.col - col} />);
              cells.push(
                <td
                  key={`cell-${cell.col}`}
                  colSpan={cell.span}
                  className={`rounded-lg px-2 py-2 text-center ${CELL_STYLE[cell.kind]}`}
                >
                  {cell.label}
                </td>,
              );
              col = cell.col + cell.span;
            }
            if (col < columns.length) cells.push(<td key="rest" colSpan={columns.length - col} />);
            return (
              <tr key={row.assessmentId}>
                <th scope="row" className="py-1 pr-2 text-left align-middle">
                  <Link
                    href={`/modules/${moduleId}/assessments/${row.assessmentId}`}
                    className="underline-offset-2 hover:underline"
                  >
                    {row.title}
                  </Link>
                  <span className="text-muted-foreground block font-normal">{row.subtitle}</span>
                </th>
                {cells}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
