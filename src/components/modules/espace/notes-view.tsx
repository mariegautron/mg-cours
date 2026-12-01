import { frDate } from "@/lib/fr-time";
import { formatNumber } from "@/lib/format";
import { Markdown } from "@/components/markdown";
import { CriterionLevels } from "@/components/results/criterion-levels";
import { Empty, type EspaceData, card } from "@/components/modules/espace/shared";

/** Appréciation publiée, en tête de « Notes et corrigés ». */
function ModuleAppreciation({ text }: { text: string }) {
  return (
    <section aria-labelledby="appreciation" className={`${card} mb-5`}>
      <h2 id="appreciation" className="mb-2 text-sm font-semibold">
        Appréciation du module
      </h2>
      <p className="text-base leading-relaxed whitespace-pre-line">{text}</p>
    </section>
  );
}

export function NotesView({ data }: { data: EspaceData }) {
  if (!data.results.length && data.appreciation) {
    return (
      <div className="max-w-3xl">
        <h1 className="mb-4">Notes et corrigés</h1>
        <ModuleAppreciation text={data.appreciation} />
      </div>
    );
  }
  if (!data.results.length) {
    return (
      <Empty
        title="Notes et corrigés"
        text="Aucun résultat n’est publié pour l’instant. Tes notes et tes corrigés apparaîtront ici dès que Marie les aura publiés."
      />
    );
  }
  // Le plus récent en premier : seul celui-ci est déplié quand il y en a plusieurs.
  const results = [...data.results].sort((a, b) =>
    (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
  );
  return (
    <div className="max-w-3xl">
      <h1 className="mb-4">Notes et corrigés</h1>
      {data.appreciation ? <ModuleAppreciation text={data.appreciation} /> : null}
      {results.length > 1 ? (
        <nav aria-label="Tes résultats" className={`${card} mb-5`}>
          <h2 className="mb-2 text-sm font-semibold">Vue d’ensemble</h2>
          <ul className="divide-y text-sm">
            {results.map(({ sheet }, i) => (
              <li key={i}>
                <a
                  href={`#resultat-${i}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 underline-offset-2 hover:underline"
                >
                  <span className="font-medium">{sheet.title}</span>
                  <span className="font-heading text-lg font-bold">
                    {sheet.value !== null
                      ? `${formatNumber(sheet.value)} / ${formatNumber(sheet.maxScore)}`
                      : "Pas de note"}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <ul className="space-y-5">
        {results.map(({ sheet, publishedAt }, i) => {
          const feedback = [
            ["Ce qui est réussi", sheet.strengths],
            ["Pour progresser", sheet.progress],
            ["Commentaire", sheet.feedback],
            ["Un mot pour toi", sheet.personalNote],
          ].filter(([, text]) => text?.trim());
          return (
            <li key={i} id={`resultat-${i}`} className={`${card} scroll-mt-4`}>
              <details open={i === 0} className="group/result">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <div>
                    <h2 className="text-sm font-semibold">{sheet.title}</h2>
                    <p className="text-muted-foreground text-sm">
                      {[
                        sheet.date ? frDate(sheet.date) : null,
                        sheet.isGroupGrade ? "Note de groupe" : "Note individuelle",
                        publishedAt ? `publié le ${frDate(publishedAt)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>

                    {sheet.value !== null ? (
                      <p className="bg-muted mt-2 inline-flex items-baseline gap-1 rounded-xl px-4 py-2">
                        <span className="font-heading text-5xl font-bold">
                          {formatNumber(sheet.value)}
                        </span>
                        <span className="text-foreground/80 text-xl font-semibold">
                          / {formatNumber(sheet.maxScore)}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-2 text-xl font-bold">Pas de note</p>
                    )}
                  </div>
                  <span className="text-muted-foreground text-sm">
                    <span className="group-open/result:hidden">Voir le détail ▾</span>
                    <span className="hidden group-open/result:inline">Masquer ▴</span>
                  </span>
                </summary>
                <div className="mt-3">
                  {/* L'aperçu côté enseignante n'a pas de route PDF : le bouton y est masqué. */}
                  {data.token !== "apercu" ? (
                    <a
                      href={`${data.base}/pdf/${i + 1}`}
                      className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-lg px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none"
                    >
                      Télécharger mon PDF
                    </a>
                  ) : null}
                  {feedback.length ? (
                    <dl className="mt-4 space-y-3 text-base">
                      {feedback.map(([label, text]) => (
                        <div
                          key={label}
                          className={
                            label === "Ce qui est réussi"
                              ? "border-status-ready bg-muted rounded-xl border p-4"
                              : label === "Pour progresser"
                                ? "border-status-todo bg-muted rounded-xl border p-4"
                                : "bg-muted/30 rounded-xl border p-4"
                          }
                        >
                          <dt className="font-heading mb-1 text-lg font-bold">{label}</dt>
                          <dd className="leading-relaxed">
                            <Markdown source={text ?? ""} headingLevel={4} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {sheet.attendance === "present" && sheet.criteria.length > 0 ? (
                    <div className="mt-4 space-y-2">
                      <h3 className="text-sm font-semibold">Détail par critère</h3>
                      {sheet.axes.some((a) => a.comment) ? (
                        <ul className="space-y-1 text-base">
                          {sheet.axes
                            .filter((a) => a.comment)
                            .map((a) => (
                              <li key={a.label ?? "autres"}>
                                <strong>{a.label ?? "Autres critères"}</strong> : {a.comment}
                              </li>
                            ))}
                        </ul>
                      ) : null}
                      <ul className="space-y-4 text-base">
                        {sheet.criteria.map((c, ci) => (
                          <li
                            key={c.label + ci}
                            className="bg-background space-y-3 rounded-xl border p-4"
                          >
                            <p className="flex flex-wrap items-center justify-between gap-2">
                              <strong className="font-heading text-lg">
                                {c.axis ? `${c.axis} · ` : ""}
                                {c.label}
                              </strong>
                              <span className="bg-muted rounded-full px-3 py-1 font-bold">
                                {c.points === null
                                  ? "Critère non évalué"
                                  : `${formatNumber(c.points)} / ${formatNumber(c.max)}`}
                                {c.isBonus ? " (bonus)" : ""}
                              </span>
                            </p>
                            {c.points !== null && c.max > 0 ? (
                              <div
                                className="bg-muted h-2 overflow-hidden rounded-full"
                                aria-hidden="true"
                              >
                                <div
                                  className="bg-primary h-2 rounded-full"
                                  style={{ width: `${Math.min(100, (c.points / c.max) * 100)}%` }}
                                />
                              </div>
                            ) : null}
                            {c.levels?.length ? (
                              <CriterionLevels levels={c.levels} />
                            ) : c.level?.description ? (
                              <p className="text-base leading-relaxed">
                                <span className="font-semibold">Palier obtenu : </span>
                                {c.level.description}
                              </p>
                            ) : null}
                            {c.comment ? (
                              <div className="border-primary/60 border-l-4 pl-4 text-base leading-relaxed">
                                <Markdown source={c.comment} headingLevel={4} />
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {sheet.comments.length > 0 ? (
                    <div className="mt-4">
                      <h3 className="text-sm font-semibold">Commentaires</h3>
                      <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
                        {sheet.comments.map((c, ci) => (
                          <li key={ci}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
