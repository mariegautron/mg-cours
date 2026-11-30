import Link from "next/link";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { averageText, notesCellText, type NotesTable } from "@/lib/assessments/class-notes";

const AVERAGES = ["Moyenne groupe", "Moyenne individuelle", "Moyenne finale"] as const;

/** Toutes les notes de la classe : une ligne par personne, une colonne par évaluation. */
export function ClassNotesTable({
  moduleId,
  table,
  statusOf,
}: {
  moduleId: string;
  table: NotesTable;
  /** Précision sous la moyenne finale (provisoire, rattrapage en attente, bonus). */
  statusOf: ReadonlyMap<string, string>;
}) {
  const head = "bg-muted sticky top-0 z-10 p-2 text-left align-bottom";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Notes sur 20. « R » : note du rattrapage, elle remplace celle de l’évaluation.
        </p>
        <Button asChild size="touch" variant="secondary">
          <a href={`/api/modules/${moduleId}/notes`}>
            <Download aria-hidden />
            Exporter le tableau (CSV)
          </a>
        </Button>
      </div>
      <div
        role="region"
        aria-label="Notes de la classe, tableau défilable"
        tabIndex={0}
        className="focus-visible:ring-ring max-h-[70vh] overflow-auto rounded-md border focus-visible:ring-2 focus-visible:outline-none"
      >
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            Notes sur 20 de chaque étudiant·e, par évaluation, avec les moyennes
          </caption>
          <thead>
            <tr>
              <th scope="col" className={`${head} left-0 z-20`}>
                Étudiant·e
              </th>
              {table.assessments.map((a) => (
                <th key={a.id} scope="col" className={`${head} min-w-28`}>
                  {a.title}
                  {a.isBonus ? <span className="block font-normal">bonus</span> : null}
                </th>
              ))}
              {AVERAGES.map((label) => (
                <th key={label} scope="col" className={`${head} min-w-24`}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.studentId}>
                <th
                  scope="row"
                  className="bg-card sticky left-0 border-t p-2 text-left font-medium"
                >
                  <Link href={`/students/${r.studentId}`} className="underline underline-offset-2">
                    {r.lastName} {r.firstName}
                  </Link>
                </th>
                {r.cells.map((c, i) => (
                  <td key={table.assessments[i].id} className="border-t p-2 tabular-nums">
                    {c.makeup && c.value !== null ? (
                      <>
                        {averageText(c.value)}{" "}
                        <abbr title="Note du rattrapage" className="no-underline">
                          <span aria-hidden>R</span>
                          <span className="sr-only">(note du rattrapage)</span>
                        </abbr>
                      </>
                    ) : (
                      notesCellText(c) || "—"
                    )}
                  </td>
                ))}
                <td className="border-t p-2 tabular-nums">{averageText(r.groupAverage) || "—"}</td>
                <td className="border-t p-2 tabular-nums">
                  {averageText(r.individualAverage) || "—"}
                </td>
                <td className="border-t p-2 font-semibold tabular-nums">
                  {averageText(r.finalAverage) || "—"}
                  {statusOf.get(r.studentId) ? (
                    <span className="text-sun block text-xs font-semibold">
                      {statusOf.get(r.studentId)}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
