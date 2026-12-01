import { formatNumber } from "@/lib/format";
import Link from "next/link";

import { Pill } from "@/components/dashboard/pill";
import { Button } from "@/components/ui/button";
import { groupByAxis } from "@/lib/assessments/scoring";
import type { AssessmentDetail } from "@/lib/assessments/queries";

/** Onglet « Grille » : critères et paliers, ou de quoi en créer une. */
export function GridTab({
  assessment,
  editHref,
  moduleCount,
}: {
  assessment: AssessmentDetail;
  editHref: string;
  /** Modules qui utilisent cette grille : la modifier les touche tous. */
  moduleCount: number;
}) {
  const grid = assessment.grading_grid;
  if (!grid)
    return (
      <section aria-labelledby="gr" className="bg-card space-y-3 rounded-xl border p-4">
        <h2 id="gr" className="text-sm font-semibold">
          Grille de correction
        </h2>
        <p className="text-muted-foreground text-sm">
          Pas de grille pour l’instant : la note se saisit directement, sur{" "}
          {formatNumber(assessment.maxScore)}. Une grille donne des critères et des paliers à la
          correction, et se remet aux étudiant·es avant le travail.
        </p>
        <div className="flex flex-wrap gap-2" data-action="ev-grid">
          <Button asChild variant="secondary">
            <Link href="/assessments/grids/new">Créer la grille</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href={editHref}>Reprendre une grille existante</Link>
          </Button>
        </div>
      </section>
    );

  const total =
    Math.round(grid.criteria.filter((c) => !c.is_bonus).reduce((n, c) => n + c.weight, 0) * 100) /
    100;
  return (
    <section aria-labelledby="gr" className="bg-card space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="gr" className="text-sm font-semibold">
          {grid.name}
        </h2>
        <Pill tone={total === assessment.maxScore ? "ok" : "warn"}>
          Total {formatNumber(total)} sur {formatNumber(assessment.maxScore)}
        </Pill>
        <Link
          href={`/assessments/grids/${grid.id}/edit`}
          className="text-muted-foreground hover:text-foreground ml-auto inline-flex min-h-11 items-center text-[0.8125rem] font-medium"
        >
          Modifier la grille
        </Link>
      </div>
      <p className="text-muted-foreground text-sm">
        {moduleCount > 1
          ? `Utilisée dans ${moduleCount} modules : si tu la modifies, elle change pour tous.`
          : "Cette grille ne sert que dans ce module."}{" "}
        Un bonus est plafonné : la note ne dépasse jamais le barème.
      </p>
      {groupByAxis(grid.criteria, grid.axes).map((g, i) => (
        <div key={g.axis?.id ?? `loose-${i}`} className="space-y-2">
          {g.axis ? (
            <h3 className="flex justify-between gap-3 pt-1 text-sm font-semibold">
              Axe · {g.axis.label}
              <span className="text-muted-foreground font-normal">
                {formatNumber(
                  g.criteria.filter((c) => !c.is_bonus).reduce((n, c) => n + c.weight, 0),
                )}{" "}
                points
              </span>
            </h3>
          ) : null}
          {g.criteria.map((c) => (
            <div key={c.id} className="border-hairline border-t pt-3">
              <p className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                <span className="font-medium">
                  {c.label}
                  {c.is_bonus ? " (bonus)" : ""}
                </span>
                <span className="text-muted-foreground">
                  {formatNumber(c.weight)} point{c.weight > 1 ? "s" : ""}
                </span>
              </p>
              {c.levels.length > 0 ? (
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {c.levels.map((l) => (
                    <li key={l.id} className="bg-inset-card rounded-lg border p-2 text-sm">
                      <strong className="font-semibold">
                        {formatNumber(l.points)} pt{l.points >= 2 ? "s" : ""}
                      </strong>
                      <span className="text-muted-foreground block text-[0.8125rem]">
                        {l.description}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">
                  Saisie libre des points, de 0 à {formatNumber(c.weight)}.
                </p>
              )}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
