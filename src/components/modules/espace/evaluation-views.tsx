import { ArrowDown, ArrowRight } from "lucide-react";
import Link from "next/link";
import { Markdown } from "@/components/markdown";
import { documentKind } from "@/lib/modules/espace";
import { formatSize } from "@/lib/storage/files";
import { dueLabel, isNoDepositEvaluation, type Espace } from "@/lib/modules/espace";
import { kindOf } from "@/lib/assessments/individual";
import {
  Empty,
  type EspaceData,
  StatusBadge,
  card,
  dateOfEvaluation,
  depositStatus,
  pts,
  tile,
} from "@/components/modules/espace/shared";

export function ProjetView({ espace }: { espace: Espace }) {
  if (!espace.brief) return <Empty title="Le projet" text="Le brief n’est pas encore publié." />;
  return (
    <article className="max-w-3xl">
      <h1 className="mb-4">{espace.brief.title}</h1>
      <Markdown source={espace.brief.text} headingLevel={2} />
    </article>
  );
}

export function EvaluationView({
  data,
  index,
  deposit,
  feedback,
  canDeposit = false,
}: {
  data: EspaceData;
  index: number;
  /** Retour publié d'un point d'étape : affiché en tête, avant la consigne. */
  feedback?: React.ReactNode;
  /** Zone de dépôt (rendu « dans Marelle »), calculée côté serveur par la page. */
  deposit?: React.ReactNode;
  /** La zone de dépôt est présente en bas de page : on y mène dès le haut. */
  canDeposit?: boolean;
}) {
  const { base, espace, frise } = data;
  const e = espace?.evaluations[index];
  if (!espace || !e) return <Empty title="Évaluations" text="Cette évaluation n’existe pas." />;
  const facts = [
    [e.flexible ? "Date conseillée" : "À rendre", dueLabel(dateOfEvaluation(e, frise), e.time)],
    e.sessionNumber ? ["Séance", `Séance ${e.sessionNumber}`] : null,
    e.durationMinutes ? ["Durée", `${e.durationMinutes} min`] : null,
    e.whereToSubmit ? ["Où rendre", e.whereToSubmit] : null,
    // Point d'étape : un retour commenté, jamais le mot « note ».
    kindOf(e.type) === "checkpoint"
      ? [
          "Point d’étape",
          e.groupGrade ? "Retour au groupe, sans note" : "Retour personnel, sans note",
        ]
      : ["Note", e.groupGrade ? "Note de groupe" : "Note individuelle"],
  ].filter((f): f is string[] => f !== null);

  return (
    <div className="max-w-4xl">
      {espace.evaluations.length > 1 ? (
        <nav aria-label="Les évaluations" className="mb-5">
          <ul className="flex flex-wrap gap-2">
            {espace.evaluations.map((x, i) => (
              <li key={i}>
                <Link
                  href={`${base}/evaluation/${i + 1}`}
                  aria-current={i === index ? "page" : undefined}
                  className={`focus-visible:ring-ring inline-flex min-h-11 items-center rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none ${
                    i === index ? "bg-secondary font-semibold" : "hover:bg-accent"
                  }`}
                >
                  {x.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <h1>{e.title}</h1>
      {feedback ? <div className="mt-4 [&>section+section]:mt-3">{feedback}</div> : null}
      {canDeposit ? (
        <p className="mt-4">
          <a
            href="#depot"
            className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-5 font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            Déposer mon rendu
            <ArrowDown aria-hidden className="size-4" />
          </a>
        </p>
      ) : null}
      {e.sections.length + (e.grid ? 1 : 0) > 1 ? (
        <nav aria-label="Sur cette page" className="mt-2">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {e.sections.map((x) => (
              <li key={x.heading}>
                <a
                  href={`#s-${x.heading.replace(/\s+/g, "-")}`}
                  className="underline underline-offset-2"
                >
                  {x.heading}
                </a>
              </li>
            ))}
            {e.grid ? (
              <li>
                <a href="#grille" className="underline underline-offset-2">
                  Grille
                </a>
              </li>
            ) : null}
          </ul>
        </nav>
      ) : null}
      {e.type ? <p className="text-muted-foreground mt-1">{e.type}</p> : null}
      {depositStatus(
        e,
        dateOfEvaluation(e, frise),
        data.deposits?.[e.id],
        new Date().toISOString().slice(0, 10),
      ) ? (
        <p role="status" className="bg-muted mt-3 rounded-xl border p-3 text-sm font-medium">
          {depositStatus(
            e,
            dateOfEvaluation(e, frise),
            data.deposits?.[e.id],
            new Date().toISOString().slice(0, 10),
          )}
        </p>
      ) : null}
      <dl className={`${card} mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3`}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs font-bold tracking-widest uppercase">
              {label}
            </dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {e.sections.map((s) => (
        <section
          key={s.heading}
          aria-labelledby={`s-${s.heading.replace(/\s+/g, "-")}`}
          className="mt-7"
        >
          <h2 id={`s-${s.heading.replace(/\s+/g, "-")}`} className="mb-2 text-sm font-semibold">
            {s.heading}
          </h2>
          <Markdown source={s.text} headingLevel={3} />
        </section>
      ))}
      {e.documents.length > 0 ? (
        <section aria-labelledby="eval-documents" className="mt-7">
          <h2 id="eval-documents" className="mb-2 text-sm font-semibold">
            Documents à télécharger
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            {e.documents.map((d) => (
              <li key={d.name}>
                <a
                  href={`${base}/evaluation-fichier/${index + 1}/${encodeURIComponent(d.name)}`}
                  className="underline underline-offset-2"
                >
                  Télécharger {d.name.replace(/\.[^.]+$/, "")} ({documentKind(d.name)},{" "}
                  {formatSize(d.size)})
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {deposit}
      {e.grid ? (
        <section aria-labelledby="grille" id="grille" className="mt-9 scroll-mt-6">
          <h2 className="mb-1 text-sm font-semibold">
            <span id="grille-titre">La grille d’évaluation</span>
          </h2>
          <p className="text-muted-foreground mb-3 text-sm">
            Sur {e.grid.maxScore} points. Chaque critère a un poids et des niveaux.
          </p>
          {e.grid.axes.map((axis, ai) => (
            <div key={ai} className="mb-6">
              {axis.label ? (
                <h3 className="text-sm font-semibold">
                  {axis.label}{" "}
                  <span className="text-muted-foreground text-sm font-semibold">
                    · {pts(axis.points)}
                  </span>
                </h3>
              ) : null}
              <ul className="mt-2 grid gap-3 lg:grid-cols-2">
                {axis.criteria.map((c, ci) => (
                  <li key={ci} className={card}>
                    <p className="font-semibold">
                      {c.label}
                      <span className="sr-only">, </span>
                      <span className="text-muted-foreground ml-2 text-sm font-normal">
                        {pts(c.weight)}
                        {c.bonus ? " · bonus" : ""}
                      </span>
                    </p>
                    {c.levels.length ? (
                      <ul className="mt-2 space-y-1 text-sm">
                        {c.levels.map((l, li) => (
                          <li key={li}>
                            <strong>{pts(l.points)}</strong> : {l.description}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

export function EvaluationsListView({ data }: { data: EspaceData }) {
  const { base, espace, frise } = data;
  const today = new Date().toISOString().slice(0, 10);
  if (!espace?.evaluations.length) {
    return <Empty title="Évaluations" text="Aucune évaluation n’est publiée pour l’instant." />;
  }
  return (
    <div className="max-w-3xl">
      <h1 className="mb-4">Évaluations</h1>
      <ul className="space-y-3">
        {espace.evaluations.map((e, i) => {
          const due = dateOfEvaluation(e, frise);
          const dep = data.deposits?.[e.id];
          const publishedNote = data.results.some(
            (r) => r.sheet.title === e.title || r.sheet.replacesTitle === e.title,
          );
          const status = isNoDepositEvaluation(e)
            ? null
            : e.graded || publishedNote
              ? "noté"
              : e.flexible
                ? data.followUp?.[e.id]?.review
                  ? "retour disponible"
                  : dep || data.followUp?.[e.id]?.items.length
                    ? "déposé"
                    : "dépôt ouvert"
                : dep
                  ? dep.late > 0
                    ? "rendu en retard"
                    : "rendu"
                  : e.submit.mode === "app"
                    ? due && due < today
                      ? "pas encore rendu"
                      : "à rendre"
                    : due && due < today
                      ? "rendu"
                      : "à rendre";
          return (
            <li key={i}>
              <Link
                href={`${base}/evaluation/${i + 1}`}
                className={
                  status === "retour disponible"
                    ? `${tile} !border-primary !bg-primary/10 !border-2`
                    : tile
                }
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{e.title}</strong>
                  {status ? <StatusBadge status={status} /> : null}
                </span>
                <span className="text-muted-foreground block text-sm">
                  {e.flexible
                    ? "Sans note · date conseillée"
                    : e.groupGrade
                      ? "Note de groupe"
                      : "Note individuelle"}{" "}
                  · {dueLabel(due, e.time)}
                </span>
                {status === "retour disponible" ? (
                  <span className="mt-2 inline-flex items-center gap-2 font-semibold underline underline-offset-4">
                    Lire le retour de Marie
                    <ArrowRight aria-hidden className="size-4" />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
