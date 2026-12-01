"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  finishReview,
  publishReviews,
  saveReviewField,
} from "@/app/(app)/modules/[id]/assessments/[assessmentId]/etape/actions";
import { CopyRail, CopySelect, type NavCopy } from "@/components/assessments/copy-nav";
import { RenduDocument } from "@/components/assessments/rendu-document";
import { useVersionedFields, type FieldSaver } from "@/components/assessments/use-oral-fields";
import { Button } from "@/components/ui/button";
import { WorkLayout } from "@/components/ui/layouts";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import {
  isReviewMark,
  proposeComment,
  proposeGlobal,
  REVIEW_MARK_KEYS,
  REVIEW_MARK_LABELS,
  REVIEW_MARKS,
  REVIEW_STATE_LABELS,
  reviewGaps,
  type ReviewMark,
  type ReviewState,
} from "@/lib/assessments/progress-review";
import type { SubmissionItemLike } from "@/lib/projects/submission-items";
import { cn } from "@/lib/utils";

export interface ReviewCriterion {
  id: string;
  label: string;
  /** Phrases des paliers, du plus haut au plus bas : repères de lecture seulement. */
  levels: string[];
}

export interface ReviewCopy {
  id: string;
  name: string;
  isGroup: boolean;
  members: { id: string; name: string }[];
  items: SubmissionItemLike[];
  history?: { key: string; at: string | null; by: string | null; items: SubmissionItemLike[] }[];
  values: Record<string, string>;
  versions: Record<string, number>;
  state: ReviewState;
  /** Début du retour (création de la ligne) : un dépôt plus récent affiche le bandeau. */
  startedAt: string | null;
}

const MARK_TONE: Record<ReviewMark, string> = {
  ahead: "border-mint bg-muted",
  on_track: "border-primary bg-muted",
  review: "border-sun bg-muted",
};

const STATE_TONE: Record<ReviewState, NonNullable<NavCopy["tone"]>> = {
  to_comment: "idle",
  in_progress: "todo",
  done: "ready",
  published: "published",
};

const FOLD = "bg-card rounded-xl border px-4";
const FOLD_TITLE = "min-h-11 cursor-pointer py-3 text-sm font-semibold";

/** Début du texte (ou « vide »), sur la ligne d'un bloc replié. */
function FoldHint({ text }: { text: string }) {
  const t = text.trim().replace(/\s+/g, " ");
  return (
    <span className="text-muted-foreground font-normal">
      {" "}
      · {t === "" ? "vide" : t.length > 40 ? `${t.slice(0, 40)}…` : t}
    </span>
  );
}

/**
 * Commenter un point d'étape : les copies à gauche, le rendu au centre, le retour à droite
 * (« En avance », « Sur la bonne voie », « À revoir »). Aucune note, aucun point, aucune présence.
 */
export function ProgressReviewScreen({
  moduleId,
  assessmentId,
  title,
  copies,
  criteria,
  deadline,
  initialId,
  doneCount,
  publishable,
}: {
  moduleId: string;
  assessmentId: string;
  title: string;
  copies: ReviewCopy[];
  criteria: ReviewCriterion[];
  deadline: string | null;
  initialId?: string;
  /** Retours terminés (sur `copies.length`). */
  doneCount: number;
  /** Retours terminés pas encore publiés dans leur dernière version. */
  publishable: number;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(
    Math.max(
      0,
      copies.findIndex((c) => c.id === initialId),
    ),
  );
  const [view, setView] = useState<"copy" | "criterion">("copy");
  const [criterionId, setCriterionId] = useState(criteria[0]?.id ?? "");
  const [publishing, startPublish] = useTransition();
  const [publishMessage, setPublishMessage] = useState("");
  const copy = copies[index];

  useEffect(() => {
    if (!copy) return;
    const url = new URL(window.location.href);
    url.searchParams.set("copy", copy.id);
    window.history.replaceState(null, "", url);
  }, [copy]);

  if (!copy) return <p>Aucune copie : coche des groupes dans le point d’étape.</p>;
  const go = (d: number) => setIndex((i) => Math.min(copies.length - 1, Math.max(0, i + d)));

  const nav: NavCopy[] = copies.map((c) => ({
    id: c.id,
    name: c.name,
    done: c.state === "done" || c.state === "published",
    detail: REVIEW_STATE_LABELS[c.state],
    tone: STATE_TONE[c.state],
  }));
  const select = (id: string) =>
    setIndex(
      Math.max(
        0,
        copies.findIndex((c) => c.id === id),
      ),
    );

  const publish = () =>
    startPublish(async () => {
      const res = await publishReviews(moduleId, assessmentId);
      setPublishMessage(
        res.error ??
          `${res.published ?? 0} retour${(res.published ?? 0) > 1 ? "s" : ""} publié${(res.published ?? 0) > 1 ? "s" : ""} dans l’espace des étudiant·es.`,
      );
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <PageHeader
        title={title}
        meta={`Point d’étape sans note · copie ${index + 1} sur ${copies.length} : ${copy.name} · ${doneCount} retour${doneCount > 1 ? "s" : ""} terminé${doneCount > 1 ? "s" : ""}`}
        primary={
          publishable > 0
            ? {
                id: "co-publish",
                label: publishing
                  ? "Publication…"
                  : `Mettre à jour l’espace étudiant (${publishable})`,
                onClick: publish,
                disabled: publishing,
              }
            : {
                id: "co-next",
                label: "Copie suivante",
                onClick: () => go(1),
                disabled: index === copies.length - 1,
              }
        }
        secondary={[
          {
            id: "co-prev",
            label: "Précédente",
            icon: <ChevronLeft aria-hidden />,
            onClick: () => go(-1),
            disabled: index === 0,
          },
          publishable > 0
            ? {
                id: "co-next",
                label: "Suivante",
                icon: <ChevronRight aria-hidden />,
                onClick: () => go(1),
                disabled: index === copies.length - 1,
              }
            : null,
        ]}
        more={[
          criteria.length > 0
            ? {
                id: "co-view",
                label: view === "copy" ? "Comparer un critère" : "Revenir à la copie",
                onClick: () => {
                  if (view === "copy") router.refresh();
                  setView(view === "copy" ? "criterion" : "copy");
                },
              }
            : null,
          {
            id: "co-zip",
            element: (
              <a
                href={`/api/assessments/${assessmentId}/submissions/zip`}
                className="hover:bg-muted flex min-h-11 items-center rounded-lg px-3 text-sm"
              >
                Tout télécharger (ZIP)
              </a>
            ),
          },
        ]}
      />
      <p role="status" className="text-sm empty:hidden">
        {publishMessage}
      </p>

      {view === "criterion" ? (
        <section aria-labelledby="by-crit" className="bg-card space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="by-crit" className="text-sm font-semibold">
              Par critère
            </h2>
            <label className="flex items-center gap-2 text-sm">
              Critère
              <select
                value={criterionId}
                onChange={(e) => setCriterionId(e.target.value)}
                className="border-input bg-background min-h-11 rounded-md border px-2"
              >
                {criteria.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="bg-muted/40 rounded-lg border p-3 text-sm">
            {REVIEW_MARKS.map((m) => {
              const who = copies.filter((c) => c.values[`mark:${criterionId}`] === m);
              return (
                <p key={m}>
                  <strong>{REVIEW_MARK_LABELS[m]}</strong> :{" "}
                  {who.length ? who.map((c) => c.name).join(", ") : "—"}
                </p>
              );
            })}
            <p>
              <strong>Sans repère</strong> :{" "}
              {copies
                .filter((c) => !isReviewMark(c.values[`mark:${criterionId}`]))
                .map((c) => c.name)
                .join(", ") || "—"}
            </p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th scope="col" className="p-2 font-medium">
                  Copie
                </th>
                <th scope="col" className="p-2 font-medium">
                  Repère
                </th>
                <th scope="col" className="p-2 font-medium">
                  Commentaire
                </th>
                <th scope="col" className="p-2">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {copies.map((c, i) => {
                const mark = c.values[`mark:${criterionId}`];
                return (
                  <tr key={c.id} className="border-b align-top">
                    <th scope="row" className="p-2 text-left font-medium">
                      {c.name}
                    </th>
                    <td className="p-2">
                      {isReviewMark(mark) ? (
                        <span className={cn("rounded-md border px-2 py-0.5", MARK_TONE[mark])}>
                          {REVIEW_MARK_LABELS[mark]}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-2 whitespace-pre-wrap">
                      {c.values[`comment:${criterionId}`] || "—"}
                    </td>
                    <td className="p-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setIndex(i);
                          setView("copy");
                        }}
                      >
                        Ouvrir la copie
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : (
        <WorkLayout
          list={<CopyRail copies={nav} currentId={copy.id} onSelect={select} />}
          compact={<CopySelect copies={nav} currentId={copy.id} onSelect={select} />}
          side={
            <ReviewPanel
              key={copy.id}
              moduleId={moduleId}
              assessmentId={assessmentId}
              copy={copy}
              criteria={criteria}
              onNext={index < copies.length - 1 ? () => go(1) : undefined}
            />
          }
        >
          <RenduDocument
            key={copy.id}
            moduleId={moduleId}
            assessmentId={assessmentId}
            copy={copy}
            deadline={deadline}
            startedAt={copy.state === "done" || copy.state === "published" ? null : copy.startedAt}
          />
        </WorkLayout>
      )}
    </div>
  );
}

function ReviewPanel({
  moduleId,
  assessmentId,
  copy,
  criteria,
  onNext,
}: {
  moduleId: string;
  assessmentId: string;
  copy: ReviewCopy;
  criteria: ReviewCriterion[];
  onNext?: () => void;
}) {
  const router = useRouter();
  const save = useCallback<FieldSaver>(
    (field, value, baseVersion, force) =>
      saveReviewField(moduleId, assessmentId, copy.id, field, value, baseVersion, force),
    [moduleId, assessmentId, copy.id],
  );
  const f = useVersionedFields(save, { values: copy.values, versions: copy.versions });
  const [state, setState] = useState<ReviewState>(copy.state);
  const [showRecap, setShowRecap] = useState(false);
  const [finishing, startFinish] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const marks: Record<string, string> = {};
  const comments: Record<string, string> = {};
  for (const c of criteria) {
    marks[c.id] = f.values[`mark:${c.id}`] ?? "";
    comments[c.id] = f.values[`comment:${c.id}`] ?? "";
  }
  const global = f.values.global ?? "";
  const gaps = reviewGaps(criteria, marks, comments, global);

  // Modifier un retour terminé le repasse « en cours » (même règle que le serveur).
  const setPublic = (field: string, value: string, immediate = false) => {
    f.set(field, value, immediate);
    if (state === "done" || state === "published") setState("in_progress");
    else if (state === "to_comment") setState("in_progress");
  };

  function pickMark(criterionId: string, mark: ReviewMark) {
    const field = `mark:${criterionId}`;
    setPublic(field, f.values[field] === mark ? "" : mark, true);
  }

  function onCardKey(e: React.KeyboardEvent, criterionId: string) {
    const target = e.target as HTMLElement;
    if (["TEXTAREA", "INPUT", "SELECT"].includes(target.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const mark = REVIEW_MARK_KEYS[e.key.toUpperCase()];
    if (mark) {
      e.preventDefault();
      pickMark(criterionId, mark);
    }
  }

  const finish = (done: boolean) =>
    startFinish(async () => {
      await f.flush();
      const res = await finishReview(moduleId, assessmentId, copy.id, done);
      if (res.error) {
        setError(res.error);
        return;
      }
      setError(null);
      setState(done ? "done" : "in_progress");
      setShowRecap(false);
      router.refresh();
    });

  const status = f.hasConflict
    ? "Conflit à résoudre"
    : f.failed
      ? "Pas enregistré"
      : f.saving
        ? "Enregistrement…"
        : f.dirty
          ? "Modifications en attente…"
          : f.savedAt
            ? `Enregistré à ${f.savedAt}`
            : "Tout est enregistré";

  const conflictBox = (field: string, label: string) =>
    field in f.conflicts ? (
      <div
        role="alert"
        className="border-status-todo bg-muted space-y-1 rounded-lg border p-2 text-sm"
      >
        <p className="font-semibold">{label} a changé dans un autre onglet.</p>
        <p>
          <span className="font-medium">Ici :</span> {f.values[field] || "(vide)"}
        </p>
        <p>
          <span className="font-medium">Ailleurs :</span> {f.conflicts[field] || "(vide)"}
        </p>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => f.keepMine(field)}>
            Garder la mienne
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => f.takeTheirs(field)}>
            Prendre l’autre
          </Button>
        </div>
      </div>
    ) : null;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold">{copy.name}</h2>
        <span className="rounded-md border px-2 py-0.5 text-sm">{REVIEW_STATE_LABELS[state]}</span>
        <p role="status" className="text-muted-foreground ml-auto text-sm">
          {status}
        </p>
      </div>
      <p className="text-muted-foreground text-sm">
        {criteria.length
          ? "Point d’étape sans note. Un repère par critère : en avance, sur la bonne voie ou à revoir."
          : "Point d’étape sans note : écris ton retour dans le commentaire global."}
      </p>

      {criteria.map((c) => {
        const mark = marks[c.id];
        const commentField = `comment:${c.id}`;
        return (
          <section
            key={c.id}
            aria-labelledby={`crit-${c.id}`}
            tabIndex={-1}
            onKeyDown={(e) => onCardKey(e, c.id)}
            className="bg-card space-y-2 rounded-xl border p-4"
          >
            <h3 id={`crit-${c.id}`} className="text-sm font-semibold">
              {c.label}
            </h3>
            <div role="group" aria-label={`Repère : ${c.label}`} className="flex flex-wrap gap-2">
              {REVIEW_MARKS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mark === m}
                  onClick={() => pickMark(c.id, m)}
                  className={cn(
                    "focus-visible:ring-ring min-h-11 rounded-xl border-[1.5px] px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none",
                    mark === m ? MARK_TONE[m] : "hover:bg-accent",
                  )}
                >
                  {REVIEW_MARK_LABELS[m]}
                  <span className="text-muted-foreground ml-1 text-xs" aria-hidden>
                    ({m === "ahead" ? "A" : m === "on_track" ? "V" : "R"})
                  </span>
                </button>
              ))}
            </div>
            {c.levels.length ? (
              <details className="text-sm">
                <summary className="text-muted-foreground cursor-pointer">
                  Paliers de la grille (repères de lecture)
                </summary>
                <ol className="text-muted-foreground mt-1 list-decimal space-y-0.5 pl-5">
                  {c.levels.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ol>
              </details>
            ) : null}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`c-${copy.id}-${c.id}`} className="text-sm font-medium">
                  Commentaire
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!isReviewMark(mark)}
                  title={isReviewMark(mark) ? undefined : "Choisis d’abord un repère."}
                  onClick={() =>
                    isReviewMark(mark) &&
                    setPublic(commentField, proposeComment(mark, c.label, copy.isGroup))
                  }
                >
                  Proposer
                </Button>
              </div>
              <Textarea
                id={`c-${copy.id}-${c.id}`}
                rows={2}
                maxLength={5000}
                value={f.values[commentField] ?? ""}
                onChange={(e) => setPublic(commentField, e.target.value)}
              />
              {conflictBox(commentField, "Ce commentaire")}
              {conflictBox(`mark:${c.id}`, "Ce repère")}
            </div>
          </section>
        );
      })}

      <section aria-labelledby="global-title" className="bg-card space-y-2 rounded-xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="global-title" className="text-sm font-semibold">
            <label htmlFor={`g-${copy.id}`}>Commentaire global</label>
          </h3>
          {criteria.length ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPublic("global", proposeGlobal(marks, criteria, copy.isGroup))}
            >
              Proposer
            </Button>
          ) : null}
        </div>
        <Textarea
          id={`g-${copy.id}`}
          rows={12}
          className="resize-y"
          maxLength={10000}
          value={global}
          onChange={(e) => setPublic("global", e.target.value)}
        />
        {conflictBox("global", "Le commentaire global")}
      </section>

      {copy.isGroup && copy.members.length ? (
        <details className={FOLD}>
          <summary className={FOLD_TITLE}>
            Mot perso aux membres
            <FoldHint text={copy.members.map((m) => f.values[`person:${m.id}`] ?? "").join(" ")} />
          </summary>
          <p className="text-muted-foreground pb-2 text-sm">
            Vu par la personne seule, dans son espace. Pas de présence ni d’absence ici.
          </p>
          <div className="space-y-2 pb-4">
            {copy.members.map((m) => (
              <div key={m.id} className="space-y-1">
                <label htmlFor={`p-${copy.id}-${m.id}`} className="text-sm font-medium">
                  {m.name}
                </label>
                <Textarea
                  id={`p-${copy.id}-${m.id}`}
                  rows={2}
                  maxLength={5000}
                  value={f.values[`person:${m.id}`] ?? ""}
                  onChange={(e) => setPublic(`person:${m.id}`, e.target.value)}
                />
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <details className={FOLD}>
        <summary className={FOLD_TITLE}>
          Mes notes
          <FoldHint text={f.values.private ?? ""} />
        </summary>
        <div className="space-y-1 pb-4">
          <label htmlFor={`n-${copy.id}`} className="text-muted-foreground text-sm">
            Pour toi seule, jamais envoyées
          </label>
          <Textarea
            id={`n-${copy.id}`}
            rows={3}
            maxLength={20000}
            value={f.values.private ?? ""}
            onChange={(e) => f.set("private", e.target.value)}
          />
        </div>
      </details>

      <div className="bg-background/95 sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border p-3">
        {state === "done" || state === "published" ? (
          <>
            <p className="text-sm font-semibold">
              Retour terminé{state === "published" ? " et publié" : " : pas encore publié"}.
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={finishing}
              onClick={() => finish(false)}
            >
              Rouvrir le retour
            </Button>
          </>
        ) : (
          <Button type="button" onClick={() => setShowRecap((s) => !s)} aria-expanded={showRecap}>
            Terminer le retour
          </Button>
        )}
        {onNext ? (
          <Button type="button" variant="outline" onClick={onNext}>
            Copie suivante
          </Button>
        ) : null}
        {error ? (
          <p role="alert" className="text-destructive basis-full text-sm">
            {error}
          </p>
        ) : null}
        {showRecap && state !== "done" && state !== "published" ? (
          <div className="basis-full space-y-2 rounded-lg border p-3 text-sm">
            {gaps.length ? (
              <>
                <p className="font-semibold">À vérifier (rien n’est bloquant) :</p>
                <ul className="list-disc pl-5">
                  {gaps.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>
                {criteria.length
                  ? "Chaque critère a son repère et son commentaire."
                  : "Le commentaire global est écrit."}
              </p>
            )}
            <p className="text-muted-foreground">
              Le dépôt se ferme une fois le retour terminé. Les étudiant·es le verront après «
              Mettre à jour l’espace étudiant ».
            </p>
            <Button type="button" disabled={finishing} onClick={() => finish(true)}>
              {finishing ? "Un instant…" : "Terminer le retour"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
