import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Status } from "@/components/dashboard/pill";
import { ProgressBar } from "@/components/ui/progress-ring";
import type { AssessmentRow } from "@/lib/assessments/list-data";

/** Évaluations d'un module : une ligne par évaluation, une seule action, qui suit son état. */
export function AssessmentTable({ moduleId, rows }: { moduleId: string; rows: AssessmentRow[] }) {
  const head = "text-muted-foreground-2 px-3 py-2 text-left text-xs font-normal first:pl-4";
  const cell = "border-hairline border-t px-3 py-2.5 first:pl-4";
  return (
    <div
      role="region"
      aria-label="Évaluations, tableau défilable si besoin"
      tabIndex={0}
      className="bg-card focus-visible:ring-ring overflow-x-auto rounded-xl border focus-visible:ring-2 focus-visible:outline-none"
    >
      <table className="w-full text-sm">
        <caption className="sr-only">Évaluations du module</caption>
        <thead>
          <tr>
            <th scope="col" className={head}>
              Évaluation
            </th>
            <th scope="col" className={head}>
              Type
            </th>
            <th scope="col" className={head}>
              Coef
            </th>
            <th scope="col" className={head}>
              Sujet
            </th>
            <th scope="col" className={`${head} w-38`}>
              Copies
            </th>
            <th scope="col" className={head}>
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-row-hover">
              <th scope="row" className={`${cell} min-w-52 text-left font-normal`}>
                <Link
                  href={`/modules/${moduleId}/assessments/${r.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {r.title}
                </Link>
                <span className="text-muted-foreground-2 block text-xs">{r.detail}</span>
                {r.needsReview ? (
                  <Status state="todo" className="mt-1">
                    Reprise : à relire
                  </Status>
                ) : null}
              </th>
              <td className={`${cell} text-muted-foreground`}>{r.type}</td>
              <td className={cell}>{r.coefficient}</td>
              <td className={cell}>
                <Status state={r.subject.state}>{r.subject.label}</Status>
              </td>
              <td className={`${cell} text-[0.8125rem] whitespace-nowrap`}>
                {r.handled} / {r.expected} {r.ungraded ? "retours faits" : "corrigées"}
                <ProgressBar value={r.handled} max={r.expected} className="mt-1" />
              </td>
              <td className={`${cell} whitespace-nowrap`} data-action="e-row">
                <Link
                  href={r.action.href}
                  className="text-row-action hover:text-foreground inline-flex min-h-11 items-center font-medium"
                  {...(r.action.newTab ? { target: "_blank", rel: "noopener" } : undefined)}
                >
                  {r.action.label}
                  <span className="sr-only">
                    {" "}
                    : {r.title}
                    {r.action.newTab ? " (nouvel onglet)" : ""}
                  </span>
                  <ChevronRight aria-hidden className="size-4" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
