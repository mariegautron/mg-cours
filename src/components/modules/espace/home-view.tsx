import { ArrowRight, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { FriseProjected } from "@/components/modules/frise-view";
import {
  dueLabel,
  isNoDepositEvaluation,
  nextEvaluationIndex,
  quizIsOpen,
} from "@/lib/modules/espace";
import { parisLongDateTime } from "@/lib/deposits/rules";
import { type EspaceData, card, dateOfEvaluation, tile } from "@/components/modules/espace/shared";

/** « Il te reste 2 jours » à 3 jours ou moins de la date limite ; sinon `null`. */
function reminder(due: string | null, today: string): string | null {
  if (!due || due < today) return null;
  const days = Math.round(
    (new Date(`${due}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000,
  );
  if (days > 3) return null;
  return days === 0 ? "C’est aujourd’hui." : `Il te reste ${days} jour${days > 1 ? "s" : ""}.`;
}

/** Accueil : les retours publiés sur les points d'étape, un lien direct par retour. */
function ReviewCallout({ data }: { data: EspaceData }) {
  const ready = (data.espace?.evaluations ?? [])
    .map((e, index) => ({ e, index }))
    .filter(({ e }) => data.followUp?.[e.id]?.review);
  if (ready.length === 0) return null;
  return (
    <section
      aria-labelledby="retours"
      className="border-primary bg-primary/10 rounded-xl border-2 p-5"
    >
      <h2 id="retours" className="title-display flex items-center gap-2 text-xl">
        <MessageSquareText aria-hidden className="size-6 shrink-0" />
        {ready.length > 1 ? "Les retours de Marie" : "Le retour de Marie est arrivé"}
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {ready.map(({ e, index }) => (
          <li key={e.id}>
            <Link
              href={`${data.base}/evaluation/${index + 1}`}
              className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              Lire le retour : {e.title}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AccueilView({ data }: { data: EspaceData }) {
  const { base, espace, frise, results, firstName } = data;
  const today = new Date().toISOString().slice(0, 10);
  // Exclues de « Prochain rendu » : déjà rendue, note publiée, oral ou point d'étape sans dépôt.
  const noted = new Set(results.flatMap((r) => [r.sheet.title, r.sheet.replacesTitle ?? ""]));
  const settled = new Set([
    ...Object.keys(data.deposits ?? {}),
    ...Object.entries(data.followUp ?? {})
      .filter(([, f]) => f.review || f.items.length)
      .map(([id]) => id),
    ...(espace?.evaluations ?? [])
      .filter((e) => noted.has(e.title) || isNoDepositEvaluation(e))
      .map((e) => e.id),
  ]);
  const nextIndex = nextEvaluationIndex(espace, frise, today, settled);
  const next = nextIndex !== null ? espace!.evaluations[nextIndex] : null;
  const quizOpen = quizIsOpen(espace?.quiz ?? null);

  return (
    <div className="space-y-6">
      <h1>Bonjour{firstName ? ` ${firstName}` : ""}</h1>

      <ReviewCallout data={data} />

      {quizOpen && espace?.quiz ? (
        <section aria-labelledby="quiz" className="bg-card card-featured rounded-xl border p-4">
          <h2 id="quiz" className="title-display text-xl">
            {data.quizMakeupPlanned
              ? "Rattrapage prévu"
              : "Ton évaluation individuelle est ouverte"}
          </h2>
          <p className="mt-1">
            {espace.quiz.title}
            {espace.quiz.closesAt ? ` · jusqu’au ${parisLongDateTime(espace.quiz.closesAt)}` : ""}
          </p>
          {data.quizMakeupPlanned ? (
            <p className="mt-2">
              Tu passeras l’évaluation en rattrapage : Marie te donnera la date et le lien.
            </p>
          ) : espace.quiz.url ? (
            <a
              href={espace.quiz.url}
              className="bg-primary text-primary-foreground focus-visible:ring-ring mt-3 inline-flex min-h-11 items-center rounded-lg px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              Passer le QCM
            </a>
          ) : (
            <p className="text-muted-foreground mt-2 text-sm">
              Utilise le lien du QCM qui t’a été donné en classe.
            </p>
          )}
        </section>
      ) : null}

      {!next && espace?.evaluations.length ? (
        <p className="text-muted-foreground">Rien à rendre pour l’instant.</p>
      ) : null}

      {next && nextIndex !== null ? (
        <section aria-labelledby="prochain" className="bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-[0.8125rem] font-medium">
            {next.flexible ? "Prochaine étape conseillée" : "Prochain rendu"}
          </p>
          <h2 id="prochain" className="title-display mt-1 text-xl">
            {next.title}
          </h2>
          <p className="mt-1 text-base">
            {next.flexible ? "Date conseillée" : "À rendre"} :{" "}
            <strong>{dueLabel(dateOfEvaluation(next, frise), next.time)}</strong>
            {next.whereToSubmit ? ` · ${next.whereToSubmit}` : ""}
          </p>
          {!next.flexible && reminder(dateOfEvaluation(next, frise), today) ? (
            <p className="font-semibold">{reminder(dateOfEvaluation(next, frise), today)}</p>
          ) : null}
          <p className="mt-4 flex flex-wrap gap-2">
            <Link
              href={`${base}/evaluation/${nextIndex + 1}`}
              className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-lg px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              Voir le sujet
            </Link>
            {next.grid ? (
              <Link
                href={`${base}/evaluation/${nextIndex + 1}#grille`}
                className="hover:bg-accent focus-visible:ring-ring inline-flex min-h-11 items-center rounded-lg border px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                Voir la grille
              </Link>
            ) : null}
          </p>
        </section>
      ) : null}

      <section aria-labelledby="frise" className={card}>
        <h2 id="frise" className="sr-only text-sm font-semibold">
          La frise du module
        </h2>
        <FriseProjected frise={frise} embedded />
      </section>

      <section aria-labelledby="acces" className="hidden space-y-3 min-[600px]:block">
        <h2 id="acces" className="text-sm font-semibold">
          Tout le cours au même endroit
        </h2>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {espace?.courses.length ? (
            <li>
              <Link href={`${base}/cours`} className={tile}>
                <strong>Cours</strong>
                <span className="text-muted-foreground block text-sm">
                  {espace.courses.reduce((n, c) => n + c.resources.length, 0)} fiches
                </span>
              </Link>
            </li>
          ) : null}
          {espace?.brief ? (
            <li>
              <Link href={`${base}/projet`} className={tile}>
                <strong>Projet</strong>
                <span className="text-muted-foreground block text-sm">{espace.brief.title}</span>
              </Link>
            </li>
          ) : null}
          {espace?.evaluations.length ? (
            <li>
              <Link href={`${base}/evaluation`} className={tile}>
                <strong>Évaluations</strong>
                <span className="text-muted-foreground block text-sm">
                  {espace.evaluations.length > 1
                    ? `${espace.evaluations.length} sujets et leurs grilles`
                    : "1 sujet et sa grille"}
                </span>
              </Link>
            </li>
          ) : null}
          <li>
            <Link href={`${base}/notes`} className={tile}>
              <strong>Notes et corrigés</strong>
              <span className="text-muted-foreground block text-sm">
                {results.length
                  ? `${results.length} résultat${results.length > 1 ? "s" : ""} publié${results.length > 1 ? "s" : ""}`
                  : "Rien de publié pour l’instant"}
              </span>
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}
