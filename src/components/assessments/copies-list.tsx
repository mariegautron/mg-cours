"use client";

import { formatNumber } from "@/lib/format";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";

import { Pill } from "@/components/dashboard/pill";
import { EmptyState } from "@/components/empty-state";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import {
  copyStatus,
  filterRows,
  submissionLabel,
  type Overview,
  type OverviewFilter,
  type OverviewRow,
} from "@/lib/assessments/overview";

const FILTERS: Record<OverviewFilter, { grades: string; review: string }> = {
  all: { grades: "Toutes", review: "Tous" },
  todo: { grades: "À corriger", review: "À faire" },
  done: { grades: "Corrigées", review: "Terminés" },
  missing: { grades: "Non rendues", review: "Non rendus" },
};

function statusOf(row: OverviewRow, review: boolean) {
  if (row.attendance === "absent_excused")
    return {
      tone: "warn" as const,
      label: row.makeup?.label ?? "Excusé·e · rattrapage à prévoir",
    };
  if (!review) return copyStatus(row);
  if (row.state === "done") return { tone: "ok" as const, label: "Retour terminé" };
  return {
    tone: "warn" as const,
    label: row.state === "in_progress" ? "Retour en cours" : "Retour à faire",
  };
}

/** Copies d'une évaluation : une ligne par personne ou groupe, son statut, sa note, une action. */
export function CopiesList({
  overview,
  review,
  correctHref,
  compareHref,
}: {
  overview: Overview;
  /** Point d'étape non noté : on parle de retours, sans note. */
  review: boolean;
  /** Page où l'on corrige ; `?copy=` ouvre une copie. */
  correctHref: string;
  /** Comparer un critère entre les copies, quand il y a une grille. */
  compareHref: string | null;
}) {
  const [filter, setFilter] = useState<OverviewFilter>("all");
  const rows = filterRows(overview.rows, filter);
  const tracked = overview.rows.some((r) => r.received !== undefined);
  const filters = (Object.keys(FILTERS) as OverviewFilter[]).filter(
    (f) => f !== "missing" || tracked,
  );

  return (
    <section
      id="copies"
      aria-labelledby="copies-title"
      className="bg-card scroll-mt-4 overflow-hidden rounded-xl border"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-3 pb-1">
        <h2 id="copies-title" className="text-sm font-semibold">
          {review ? "Retours" : "Copies"}{" "}
          <span className="text-muted-foreground-2 text-[0.8125rem] font-normal">
            {overview.done} / {overview.total}{" "}
            {review
              ? `terminé${overview.done > 1 ? "s" : ""}`
              : `corrigée${overview.done > 1 ? "s" : ""}`}
          </span>
        </h2>
        {overview.total > 5 ? (
          <label className="text-muted-foreground flex items-center gap-2 text-[0.8125rem]">
            Afficher
            <select
              value={filter}
              onChange={(e) => setFilter(filters.find((f) => f === e.target.value) ?? "all")}
              className="border-btn-border bg-field text-foreground h-8 rounded-lg border px-2"
            >
              {filters.map((f) => (
                <option key={f} value={f}>
                  {FILTERS[f][review ? "review" : "grades"]} ({filterRows(overview.rows, f).length})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {compareHref ? (
          <Link
            href={compareHref}
            className="text-muted-foreground hover:text-foreground ml-auto inline-flex min-h-11 items-center text-[0.8125rem] font-medium"
          >
            Comparer un critère
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        ) : null}
      </div>
      {overview.total === 0 ? (
        <EmptyState
          compact
          title="Aucune copie"
          description="Coche un groupe dans « Modifier » pour faire apparaître les copies."
        />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground px-4 pb-3 text-sm">Aucune copie dans cette liste.</p>
      ) : (
        <ul>
          {rows.map((r) => {
            const status = statusOf(r, review);
            const received = submissionLabel(r);
            const people = r.members?.join(", ");
            return (
              <li key={r.id} className="border-hairline border-t">
                <Link
                  href={`${correctHref}?copy=${r.id}`}
                  className="hover:bg-row-hover flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-2"
                >
                  <AvatarInitials name={r.title} />
                  <span className="min-w-40 flex-1">
                    {r.title}
                    {r.context || people ? (
                      <span className="text-muted-foreground-2 block text-xs">
                        {[r.context, people].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </span>
                  {received && r.state !== "done" && received.label !== "Rendu reçu" ? (
                    <span className="text-muted-foreground text-xs">{received.label}</span>
                  ) : null}
                  <Pill tone={status.tone}>{status.label}</Pill>
                  {review ? null : (
                    <span className="w-14 text-right tabular-nums">
                      {r.value === null ? (
                        <span className="sr-only">sans note</span>
                      ) : (
                        formatNumber(r.value)
                      )}
                    </span>
                  )}
                  <span className="text-row-action flex w-24 items-center justify-end font-medium">
                    {r.state === "done" ? "Revoir" : review ? "Commenter" : "Corriger"}
                    <ChevronRight aria-hidden className="size-4" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
