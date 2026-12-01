import { formatNumber } from "@/lib/format";
import Link from "next/link";

import { MargotBubble } from "@/components/margot-bubble";
import { ProgressRing } from "@/components/ui/progress-ring";
import { endLabel } from "@/lib/assessments/pace";

export interface AssessmentSummaryData {
  done: number;
  total: number;
  ungraded: boolean;
  /** Moyenne des copies corrigées, sur `maxScore`. */
  average: number | null;
  maxScore: number;
  /** Personnes dont le résultat est publié. */
  publishedCount: number;
  /** Absences excusées de cette évaluation, et rattrapages déjà notés. */
  makeups: { total: number; done: number };
  /** Jour de fin au rythme actuel (AAAA-MM-JJ). */
  expectedEnd: string | null;
  today: string;
}

/** Colonne résumé d'une évaluation : avancée, moyenne, publication, rattrapages, Hyperplanning. */
export function AssessmentSummary({
  data,
  rattrapagesHref,
  hyperplanningHref,
}: {
  data: AssessmentSummaryData;
  rattrapagesHref: string;
  /** Tableau à saisir, une fois les notes publiées. */
  hyperplanningHref: string | null;
}) {
  const complete = data.total > 0 && data.done >= data.total;
  const noun = data.ungraded ? "retour" : "copie";
  const verb = data.ungraded ? "terminé" : "corrigée";
  const plural = data.done > 1 ? "s" : "";
  const row =
    "border-hairline text-muted-foreground flex justify-between gap-3 border-t pt-2 text-[0.8125rem]";
  const value = "text-foreground text-right font-medium";
  return (
    <aside
      aria-label="Résumé de l’évaluation"
      className="bg-card flex flex-col gap-3 rounded-xl border p-4"
    >
      <div className="flex items-center gap-3.5">
        <ProgressRing
          value={data.done}
          max={data.total}
          tone={complete ? "ready" : "todo"}
          size={72}
        />
        <p>
          <span className="title-display block text-[2.125rem] leading-none tracking-[-0.02em]">
            {data.done}
            <span className="text-muted-foreground-2 text-xl"> / {data.total}</span>
          </span>
          <span className="text-muted-foreground text-[0.8125rem]">
            {noun}
            {plural} {verb}
            {plural}
          </span>
        </p>
      </div>
      <dl className="space-y-2">
        {data.ungraded ? null : (
          <>
            <div className={row}>
              <dt>{complete ? "Moyenne" : "Moyenne provisoire"}</dt>
              <dd className={value}>
                {data.average === null
                  ? "–"
                  : `${formatNumber(data.average)} / ${formatNumber(data.maxScore)}`}
              </dd>
            </div>
            <div className={row}>
              <dt>Publication</dt>
              <dd className={value}>
                {data.publishedCount === 0
                  ? "pas encore"
                  : `${data.publishedCount} personne${data.publishedCount > 1 ? "s" : ""}`}
              </dd>
            </div>
          </>
        )}
        {data.makeups.total > 0 ? (
          <div className={row}>
            <dt>Rattrapages</dt>
            <dd className={value}>
              <Link href={rattrapagesHref} className="underline underline-offset-2">
                {data.makeups.done} / {data.makeups.total} noté
                {data.makeups.done > 1 ? "s" : ""}
              </Link>
            </dd>
          </div>
        ) : null}
        {hyperplanningHref ? (
          <div className={row}>
            <dt>Saisie Hyperplanning</dt>
            <dd className={value}>
              <a
                href={hyperplanningHref}
                data-action="ev-hyper"
                className="underline underline-offset-2"
              >
                tableau (CSV)
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
      {data.expectedEnd ? (
        <MargotBubble>
          À ce rythme, fini <strong>{endLabel(data.expectedEnd, data.today)}</strong>.
        </MargotBubble>
      ) : null}
    </aside>
  );
}
