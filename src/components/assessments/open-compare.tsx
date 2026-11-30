"use client";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import {
  coverageLabel,
  wordCount,
  type FairAlert,
  type PreparedAnswer,
} from "@/lib/assessments/open-fairness";
import { LETTERS } from "@/lib/assessments/oral-space";

/**
 * « Comparer » les réponses à une question : une colonne par palier choisi, avec la longueur et les
 * notions de l'attendu. Les écarts à regarder sont en tête, avec un lien vers les deux copies.
 */
export function OpenCompare({
  answers,
  alerts,
  onCompare,
}: {
  answers: readonly PreparedAnswer[];
  alerts: readonly FairAlert[];
  /** Ouvre les deux réponses côte à côte. */
  onCompare: (a: string, b: string) => void;
}) {
  const ungraded = answers.filter((a) => !(LETTERS as readonly string[]).includes(a.letter));
  return (
    <div className="space-y-3">
      {alerts.length > 0 ? (
        <Notice level="warning" title={`À comparer (${alerts.length})`}>
          <ul className="space-y-1">
            {alerts.map((alert) => (
              <li
                key={`${alert.a.key}-${alert.b.key}`}
                className="flex flex-wrap items-center gap-2"
              >
                <span>{alert.reason}</span>
                <Button
                  type="button"
                  size="touch"
                  variant="ghost"
                  onClick={() => onCompare(alert.a.key, alert.b.key)}
                >
                  Voir côte à côte
                  <span className="sr-only">
                    {" "}
                    : {alert.a.name} et {alert.b.name}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </Notice>
      ) : (
        <p className="text-muted-foreground text-sm">Rien à comparer sur cette question.</p>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {LETTERS.map((letter) => {
          const column = answers.filter((a) => a.letter === letter);
          return (
            <section key={letter} aria-label={`Palier ${letter}`} className="space-y-2">
              <h3 className="text-sm font-semibold">
                {letter} · {column.length} réponse{column.length > 1 ? "s" : ""}
              </h3>
              {column.map((a) => (
                <article key={a.key} className="bg-card space-y-1 rounded-lg border p-2 text-sm">
                  <h4 className="font-medium">{a.name}</h4>
                  <p className="text-muted-foreground text-xs">
                    {[
                      `${wordCount(a.text)} mot${wordCount(a.text) > 1 ? "s" : ""}`,
                      coverageLabel(a.coverage),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <details>
                    <summary className="min-h-11 cursor-pointer py-2">Lire la réponse</summary>
                    <p className="whitespace-pre-wrap">{a.text.trim() || "Pas de réponse."}</p>
                  </details>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {ungraded.length > 0 ? (
        <p className="text-muted-foreground text-sm">
          Sans palier : {ungraded.map((a) => a.name).join(", ")}.
        </p>
      ) : null}
    </div>
  );
}
