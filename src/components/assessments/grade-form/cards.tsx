import { PrivateMark } from "@/components/notebook/private-checkbox";
import type { ObservationLine } from "@/lib/assessments/session";
import { formatNumber } from "@/lib/format";
import { frDate } from "@/lib/fr-time";
import { submissionSummary, type SubmissionLine } from "@/lib/projects/submission-items";

/** Bande « Rendu » : sur toute la largeur, avant les critères. */
export function SubmissionsCard({
  title,
  submissions,
  submissionsHref,
}: {
  title: string;
  submissions: SubmissionLine[];
  submissionsHref: string | null;
}) {
  return (
    <details
      aria-label={`Rendu de ${title}`}
      className="bg-card rounded-xl border p-3 text-sm shadow-sm"
    >
      <summary className="min-h-8 cursor-pointer font-bold">
        Rendu ·{" "}
        <span className="font-normal">
          {submissions.length === 0
            ? "aucun rendu"
            : `${submissions.length} élément${submissions.length > 1 ? "s" : ""}`}
        </span>
      </summary>
      <div className="space-y-2 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Rendu</h2>
          {submissions.length === 0 ? <span>{submissionSummary(0)}</span> : null}
          {submissions.map((l) => (
            <a
              key={l.id}
              href={l.href}
              className="bg-muted/40 focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-3 font-medium focus-visible:ring-2 focus-visible:outline-none"
              {...(l.kind === "link"
                ? { target: "_blank", rel: "noopener noreferrer" }
                : { download: true })}
            >
              <span className="sr-only">
                Ouvrir {l.title} de {title}
              </span>
              <span>
                {l.kind === "link" ? "Lien" : "Fichier"} · {l.title}
              </span>
              <span className="text-muted-foreground font-normal">{l.detail}</span>
            </a>
          ))}
          {submissionsHref ? (
            <a
              href={submissionsHref}
              className="text-primary inline-flex min-h-11 items-center font-semibold underline-offset-2 hover:underline"
            >
              Ajouter un fichier ou un lien (GitHub, Figma…)
            </a>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs">
          Le rendu arrive de la personne (lien personnel) ou de toi : fichiers, ou liens GitHub,
          Figma ou autre. Rien reçu ? Tu ajoutes ce que tu as.
        </p>
      </div>
    </details>
  );
}

/** Observations de cours, en lecture : jamais envoyées avec la note. */
export function ObservationsCard({
  uid,
  observations,
}: {
  uid: string;
  observations: ObservationLine[];
}) {
  if (observations.length === 0) return null;
  return (
    <section aria-labelledby={`${uid}-obs`} className="bg-card rounded-xl border p-4 shadow-sm">
      <div className="mb-1 flex items-center gap-2">
        <h2 id={`${uid}-obs`} className="text-sm font-semibold">
          Ton carnet
        </h2>
        <span className="border-status-todo bg-muted text-sun rounded-full border px-2.5 text-xs font-bold">
          Pour toi seule
        </span>
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-medium">
          Observations ({observations.length})
        </summary>
        <ul className="mt-2 space-y-1 text-sm">
          {observations.map((o) => (
            <li key={o.id}>
              <span className="text-muted-foreground">
                {frDate(o.createdAt)}
                {observations.some((x) => x.studentId !== o.studentId) ? ` · ${o.studentName}` : ""}
                {" · "}
                {o.tag}
              </span>
              {o.note ? (
                <span className={o.isPrivate ? "italic" : undefined}> — {o.note}</span>
              ) : null}{" "}
              {o.isPrivate ? <PrivateMark /> : null}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** Note calculée pendant la saisie. */
export function TotalCard({
  uid,
  empty,
  value,
  maxScore,
  inProgress,
  detail,
}: {
  uid: string;
  /** Pas de note à montrer : dit pourquoi (« excusé·e », « pas encore notée »). */
  empty: string | null;
  value: number;
  maxScore: number;
  inProgress: string | null;
  /** Détail du calcul ; `null` : rien à détailler. */
  detail: string | null;
}) {
  return (
    <section aria-labelledby={`${uid}-total`} className="bg-card rounded-xl border p-4 shadow-sm">
      <h2 id={`${uid}-total`} className="mb-1 text-sm font-semibold">
        Total en direct
      </h2>
      <p className="font-heading text-4xl font-bold" aria-live="polite">
        {empty ? (
          <>
            <span aria-hidden>—</span>
            <span className="sr-only">Pas de note</span>{" "}
            <span className="text-muted-foreground text-base font-normal">{empty}</span>
          </>
        ) : (
          <>
            {formatNumber(value)}{" "}
            <span className="text-muted-foreground text-lg font-normal">
              / {formatNumber(maxScore)}
            </span>
          </>
        )}
      </p>
      {inProgress ? <p className="text-sun text-[0.8125rem] font-semibold">{inProgress}</p> : null}
      {detail ? <p className="text-muted-foreground text-[0.8125rem]">{detail}</p> : null}
    </section>
  );
}
