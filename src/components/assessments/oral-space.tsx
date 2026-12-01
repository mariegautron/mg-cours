"use client";

import { formatNumber } from "@/lib/format";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronRight, Flag } from "lucide-react";

import {
  clearWrittenNote,
  discardOralDraft,
  writeOralNote,
} from "@/app/(app)/modules/[id]/assessments/[assessmentId]/oral/space-actions";
import {
  OralRoutePanel,
  OralTextsPanel,
  type TextMeta,
} from "@/components/assessments/oral-texts-panel";
import { SubmissionItems } from "@/components/assessments/submission-items";
import type { SubmissionItemLike } from "@/lib/projects/submission-items";
import { textFields } from "@/lib/assessments/oral-texts";
import { useOralFields } from "@/components/assessments/use-oral-fields";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_VALUES,
  groupAttendanceLabel,
  isAttendance,
  type Attendance,
} from "@/lib/assessments/attendance";
import {
  diffLines,
  draftProgress,
  isLetter,
  LETTERS,
  letterOf,
  memberValues,
  missingForWrite,
  needsRewrite,
  recap,
  type OralCriterion,
  type WrittenSnapshot,
} from "@/lib/assessments/oral-space";

import {
  isReviewMark,
  markHistory,
  REVIEW_MARK_LABELS,
  type ReviewMark,
} from "@/lib/assessments/progress-review";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/use-confirm";
import { frTime, frDate } from "@/lib/fr-time";

export interface OralSpaceInit {
  letters: Record<string, string>;
  criterionNotes: Record<string, string>;
  pad: string;
  personNotes: Record<string, string>;
  attendance: Record<string, string>;
  versions: Record<string, number>;
  absenceRule: "group_all" | "legacy";
  fromExisting: boolean;
  written: WrittenSnapshot | null;
  writtenAt: string | null;
  /** Note actuellement enregistrée par personne (règle d'origine), pour l'ancienne note du récapitulatif. */
  before: Record<string, number | null>;
  hasNote: boolean;
  /** « À réécrire » selon le serveur (même règle que Résultats, cartes et moyennes). */
  serverRewrite?: boolean;
  /** Début de la correction (création de l'espace) ; `null` tant que rien n'est saisi. */
  startedAt?: string | null;
  /** Date de la note écrite (écrite par l'espace, sinon dernière modification de la note existante). */
  noteAt: string | null;
  resultsHref: string;
  texts: Record<string, TextMeta>;
  routed: Record<string, { dest: string; at: string }>;
  /** Prénoms de tous les étudiant·es du module (un texte de groupe n'en contient aucun). */
  moduleNames: string[];
  /** Support déposé pour ce groupe (PDF). */
  support: SubmissionItemLike[];
  /** Points d'étape rattachés (retours terminés), du plus ancien au plus récent. */
  reviews?: {
    title: string;
    date: string | null;
    who: string | null;
    marks: Record<string, string>;
    globalComment: string;
  }[];
}

const fmt = (n: number | null) => (n === null ? "—" : formatNumber(n));

/**
 * Espace de correction d'un oral (un groupe ou une personne) : une lettre par critère retenue en
 * direct, notes à trois endroits (critère, bloc-notes du groupe, personne), puis un récapitulatif
 * où apparaissent les points. Aucun point ni total dans les vues de travail.
 */
export function OralSpace({
  moduleId,
  assessmentId,
  subjectId,
  subjectName,
  isGroup,
  members,
  criteria,
  autoValidatedIds,
  maxScore,
  schoolRule,
  init,
  onNext,
  nextLabel,
  nextPending,
  afterOral = false,
  variant = "oral",
}: {
  moduleId: string;
  assessmentId: string;
  subjectId: string;
  subjectName: string;
  isGroup: boolean;
  members: { id: string; name: string }[];
  criteria: OralCriterion[];
  autoValidatedIds: string[];
  maxScore: number | null;
  schoolRule: "keep_group_grade" | "makeup";
  init: OralSpaceInit;
  onNext?: () => void;
  nextLabel?: string;
  nextPending?: boolean;
  /** Le groupe est passé : « Répartir mes notes » est actif. */
  afterOral?: boolean;
  /** « rendu » : même espace pour corriger un rendu (fichiers ou liens), sans ce qui est propre à l'oral. */
  variant?: "oral" | "rendu";
}) {
  const [askConfirm, confirmDialog] = useConfirm();
  const isRendu = variant === "rendu";
  const initial = useMemo(() => {
    const values: Record<string, string> = { pad: init.pad };
    for (const c of criteria) {
      values[`letter:${c.id}`] = init.letters[c.id] ?? "";
      values[`note:${c.id}`] = init.criterionNotes[c.id] ?? "";
    }
    for (const m of members) {
      values[`person:${m.id}`] = init.personNotes[m.id] ?? "";
      // Oral déjà noté : une présence jamais posée vaut « présent » (même règle que le serveur).
      values[`presence:${m.id}`] =
        init.attendance[m.id] ||
        (init.fromExisting || init.hasNote || init.written ? "present" : "");
    }
    for (const field of textFields(criteria))
      values[`text:${field.id}`] = init.texts[field.id]?.text ?? "";
    values.rule = init.absenceRule;
    return { values, versions: init.versions };
    // L'état de départ ne sert qu'au premier rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- état de départ, premier rendu seulement
  }, []);
  const f = useOralFields(moduleId, assessmentId, subjectId, initial);
  const [currentId, setCurrentId] = useState(
    criteria.find((c) => !c.isBonus)?.id ?? criteria[0]?.id,
  );
  const [showRecap, setShowRecap] = useState(false);
  // Un oral dont la note est écrite s'ouvre en lecture : « Modifier » ouvre un brouillon.
  // Un brouillon ouvert (« Modifier ») le reste en revenant sur la page, jusqu'à « Écrire la
  // note » ou « Abandonner le brouillon ».
  const draftKey = `oral-draft:${assessmentId}:${subjectId}`;
  const [editing, setEditingState] = useState(!init.hasNote);
  const setEditing = (v: boolean) => {
    setEditingState(v);
    try {
      if (v && init.hasNote) window.localStorage.setItem(draftKey, "1");
      else window.localStorage.removeItem(draftKey);
    } catch {
      // Stockage indisponible : le brouillon reste ouvert le temps de la page.
    }
  };
  useEffect(() => {
    try {
      // Lu après l'hydratation (le serveur ne connaît pas ce brouillon local).
      if (init.hasNote && window.localStorage.getItem(draftKey) === "1")
        queueMicrotask(() => setEditingState(true));
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- brouillon local lu une fois, après hydratation
  }, []);
  const [serverRewrite, setServerRewrite] = useState(!!init.serverRewrite);
  const [noteAt, setNoteAt] = useState<string | null>(init.noteAt);
  const readOnly = !editing;
  const [showTexts, setShowTexts] = useState(false);
  const [showRoute, setShowRoute] = useState(false);
  const textsRef = useRef<HTMLDivElement>(null);
  const routeRef = useRef<HTMLDivElement>(null);
  const [missingTexts, setMissingTexts] = useState<string[]>([]);
  const recapRef = useRef<HTMLHeadingElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [writeState, setWriteState] = useState<{ error?: string; written?: boolean; at?: string }>(
    {},
  );
  const [pendingWrite, startWrite] = useTransition();
  const [pendingDiscard, startDiscard] = useTransition();
  const [written, setWritten] = useState<WrittenSnapshot | null>(init.written);
  const cardsRef = useRef<HTMLDivElement>(null);

  const letters: Record<string, string> = {};
  for (const c of criteria) letters[c.id] = f.values[`letter:${c.id}`] ?? "";
  const attendance: Record<string, Attendance | undefined> = {};
  for (const m of members) {
    const v = f.values[`presence:${m.id}`];
    attendance[m.id] = v && isAttendance(v) ? v : undefined;
  }
  // Une seule règle : celle de la copie et des résultats (règle de l'école).
  const rule = "legacy" as const;

  const current = criteria.find((c) => c.id === currentId) ?? criteria[0];
  const progress = draftProgress(criteria, letters, autoValidatedIds);
  const missing = missingForWrite(criteria, letters, members, attendance, autoValidatedIds);
  const result = recap(criteria, letters, { autoValidatedIds, maxScore });
  const after = memberValues(result.total, result.maxScore, members, attendance, rule, schoolRule);
  const lines = diffLines(members, init.before, after, attendance);
  const liveRewrite = needsRewrite(written, letters);
  // Tant que rien n'a été réécrit ici, l'état du serveur fait foi (même règle que partout).
  const rewrite = liveRewrite || serverRewrite;
  const replaces = init.hasNote;

  function pick(letter: string) {
    if (!current || readOnly) return;
    f.set(`letter:${current.id}`, f.values[`letter:${current.id}`] === letter ? "" : letter, true);
  }

  function onCardsKey(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (readOnly && /^[a-d]$/i.test(e.key)) return;
    if (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.tagName === "SELECT")
      return;
    const key = e.key.toUpperCase();
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (LETTERS as readonly string[]).includes(key)) {
      e.preventDefault();
      const idx = LETTERS.indexOf(key as (typeof LETTERS)[number]);
      if (current?.levels[idx]) pick(key);
      return;
    }
    // Les flèches déplacent le focus sans rien enregistrer.
    if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(e.key)) {
      const buttons = Array.from(
        cardsRef.current?.querySelectorAll<HTMLButtonElement>("button[data-palier]") ?? [],
      );
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (at === -1) return;
      e.preventDefault();
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    }
  }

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

  function write() {
    startWrite(async () => {
      const res = await writeOralNote(moduleId, assessmentId, subjectId, confirm);
      if (res.error) setWriteState({ error: res.error });
      else {
        const at = frTime();
        setWriteState({ written: true, at });
        setWritten({
          letters: { ...letters },
          attendance: Object.fromEntries(
            Object.entries(attendance).filter((e): e is [string, Attendance] => !!e[1]),
          ),
          absence_rule: rule,
          value: result.total,
          per_student: after,
        });
        setMissingTexts(res.missingTexts ?? []);
        setConfirm(false);
        setNoteAt(new Date().toISOString());
        setServerRewrite(false);
        setEditing(false);
      }
    });
  }

  async function discardDraft() {
    const ok = await askConfirm({
      title: `Abandonner le brouillon de ${subjectName} ?`,
      description:
        "Les lettres et les notes reviennent à l’état d’origine ; les présences (enregistrées sur la copie), la note écrite et les résultats publiés ne bougent pas.",
      confirmLabel: "Abandonner le brouillon",
      destructive: true,
    });
    if (!ok) return;
    startDiscard(async () => {
      await discardOralDraft(moduleId, assessmentId, subjectId);
      setEditing(false);
      window.location.reload();
    });
  }

  const writeLabel = isGroup ? "Écrire la note de groupe" : "Écrire les notes";
  const blocked =
    readOnly || missing.length > 0 || f.dirty || f.hasConflict || (replaces && !confirm);
  const blockedReason = readOnly
    ? "Clique sur « Modifier » pour ouvrir un brouillon avant d’écrire la note."
    : missing.length > 0
      ? missing.join(" ")
      : f.hasConflict
        ? "Résous d’abord le conflit d’enregistrement."
        : f.dirty
          ? "Attends la fin de l’enregistrement."
          : replaces && !confirm
            ? "Confirme le remplacement de la note déjà écrite."
            : "";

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
    <div
      className={cn(
        "space-y-2",
        isRendu &&
          "bg-card min-h-0 rounded-xl border px-4 pt-3 lg:flex lg:flex-col lg:overflow-y-auto",
      )}
    >
      {confirmDialog}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3
          id={`copy-${subjectId}-title`}
          tabIndex={-1}
          className={cn("text-sm font-semibold outline-none", isRendu && "sr-only")}
        >
          {subjectName}
        </h3>
        <p
          role="status"
          className={cn("ml-auto text-sm font-medium", f.failed && "text-destructive")}
        >
          {status}
        </p>
        {noteAt ? (
          <p className="text-sm">
            {!readOnly && init.hasNote ? (
              <span className="text-sky font-semibold">
                Brouillon en cours, la note écrite reste celle du{" "}
              </span>
            ) : (
              "Note écrite le "
            )}
            {frDate(noteAt, { day: "2-digit", month: "2-digit" })} à {frTime(noteAt)}
            {" · "}
            <Link href={init.resultsHref} className="font-semibold underline underline-offset-2">
              Voir les résultats
            </Link>
          </p>
        ) : null}
        {readOnly && (init.hasNote || written) ? (
          <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Modifier
          </Button>
        ) : null}
        {readOnly && (init.hasNote || written) ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pendingDiscard}
            onClick={async () => {
              const ok = await askConfirm({
                title: `Effacer la note écrite de ${subjectName} ?`,
                description:
                  "La copie redevient « à corriger » (tes lettres et notes privées restent). Ce qui a déjà été publié reste visible jusqu’au prochain « Mettre à jour ».",
                confirmLabel: "Effacer la note",
                destructive: true,
              });
              if (!ok) return;
              startDiscard(async () => {
                const res = await clearWrittenNote(moduleId, assessmentId, subjectId);
                if (res.error) setWriteState({ error: res.error });
                else window.location.reload();
              });
            }}
          >
            Effacer la note
          </Button>
        ) : null}
        {!readOnly && init.hasNote ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pendingDiscard}
            onClick={discardDraft}
          >
            Abandonner le brouillon
          </Button>
        ) : null}
        {written ? (
          <span
            className={cn(
              "rounded-full border px-2.5 text-xs font-bold",
              rewrite ? "border-status-todo text-sun" : "border-status-ready text-mint",
            )}
          >
            {rewrite ? "Note à réécrire" : "Note écrite"}
          </span>
        ) : null}
      </div>

      {isRendu ? (
        // Rendu : présences repliées sur une ligne, pour garder les paliers visibles à 125 %.
        <details className="text-sm">
          <summary className="cursor-pointer">
            Présence : {members.filter((m) => (attendance[m.id] ?? "present") === "present").length}{" "}
            présent·e
            {members.filter((m) => (attendance[m.id] ?? "present") === "present").length > 1
              ? "s"
              : ""}{" "}
            sur {members.length} · modifier
          </summary>
          <div className="pt-1">
            {/* Présence, sur une ligne */}
            <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <legend className="sr-only">Présence</legend>
              <span className="font-medium">Présence :</span>
              {members.map((m) => (
                <label key={m.id} className="flex items-center gap-1.5">
                  <span>{m.name}</span>
                  <select
                    value={f.values[`presence:${m.id}`] ?? ""}
                    disabled={readOnly}
                    onChange={(e) => f.set(`presence:${m.id}`, e.target.value, true)}
                    className="border-input bg-background min-h-9 rounded-md border px-1.5"
                  >
                    <option value="" disabled>
                      À poser
                    </option>
                    {ATTENDANCE_VALUES.map((a) => (
                      <option key={a} value={a}>
                        {isGroup ? groupAttendanceLabel(a, schoolRule) : ATTENDANCE_LABELS[a]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>
          </div>
        </details>
      ) : (
        <>
          {/* Présence, sur une ligne */}
          <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <legend className="sr-only">Présence</legend>
            <span className="font-medium">Présence :</span>
            {members.map((m) => (
              <label key={m.id} className="flex items-center gap-1.5">
                <span>{m.name}</span>
                <select
                  value={f.values[`presence:${m.id}`] ?? ""}
                  disabled={readOnly}
                  onChange={(e) => f.set(`presence:${m.id}`, e.target.value, true)}
                  className="border-input bg-background min-h-9 rounded-md border px-1.5"
                >
                  <option value="" disabled>
                    À poser
                  </option>
                  {ATTENDANCE_VALUES.map((a) => (
                    <option key={a} value={a}>
                      {isGroup ? groupAttendanceLabel(a, schoolRule) : ATTENDANCE_LABELS[a]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        </>
      )}

      {init.reviews?.length ? (
        // Points d'étape rattachés : visibles ici (portable), jamais sur l'écran projeté.
        <details className="bg-muted/40 rounded-xl border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            Points d’étape ({init.reviews.length})
          </summary>
          <ol className="mt-2 space-y-2">
            {init.reviews.map((r, i) => (
              <li key={i} className="rounded-lg border p-2">
                <p className="font-medium">
                  {r.title}
                  {r.date ? ` · ${frDate(r.date)}` : ""}
                  {r.who ? ` · ${r.who}` : ""}
                </p>
                <ul className="text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                  {criteria
                    .filter((c) => isReviewMark(r.marks[c.id]))
                    .map((c) => (
                      <li key={c.id}>
                        {c.label} : {REVIEW_MARK_LABELS[r.marks[c.id] as ReviewMark]}
                      </li>
                    ))}
                </ul>
                {r.globalComment.trim() ? (
                  <p className="mt-1 whitespace-pre-wrap">{r.globalComment}</p>
                ) : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}

      <div
        // Rendu : la colonne est plus étroite (le rendu est à gauche) : critères en ligne, paliers
        // pleine largeur, notes privées dessous.
        className={cn("grid gap-3", !isRendu && "lg:grid-cols-[11rem_minmax(0,1fr)_16rem]")}
        onKeyDown={onCardsKey}
      >
        {/* Critères */}
        {isRendu ? (
          <ul aria-label="Critères" className="-mx-4">
            {criteria.map((c) => {
              const open = c.id === current?.id;
              return (
                <li key={c.id} className="border-hairline border-t px-4 py-2.5">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setCurrentId(c.id)}
                    className="mb-1.5 w-full cursor-pointer text-left text-[0.8125rem]"
                  >
                    {c.isBonus ? "Bonus · " : ""}
                    {c.label}
                    <span className="sr-only"> : notes et points d’étape</span>
                  </button>
                  {c.levels.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      Sans paliers : pas de lettre possible ici.
                    </p>
                  ) : (
                    <div role="group" aria-label={`Paliers de ${c.label}`} className="flex gap-1">
                      {c.levels.slice(0, LETTERS.length).map((level, i) => (
                        <button
                          key={LETTERS[i]}
                          type="button"
                          aria-pressed={letters[c.id] === LETTERS[i]}
                          title={level.description}
                          disabled={readOnly}
                          onClick={() => {
                            setCurrentId(c.id);
                            f.set(
                              `letter:${c.id}`,
                              letters[c.id] === LETTERS[i] ? "" : LETTERS[i],
                              true,
                            );
                          }}
                          className="border-btn-border text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground relative h-8 flex-1 cursor-pointer rounded-[7px] border text-sm font-semibold after:absolute after:inset-x-0 after:-inset-y-[6px] after:content-[''] disabled:opacity-60"
                        >
                          {letters[c.id] === LETTERS[i] ? "✓ " : ""}
                          {LETTERS[i]}
                          <span className="sr-only">
                            {letters[c.id] === LETTERS[i] ? " choisi" : ""} : {level.description}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {conflictBox(`letter:${c.id}`, "Cette lettre")}
                </li>
              );
            })}
          </ul>
        ) : null}
        <nav aria-label="Critères" hidden={isRendu} className={cn(!isRendu && "lg:self-start")}>
          <ul
            className={cn(
              "flex gap-1.5",
              isRendu ? "flex-wrap" : "overflow-x-auto lg:flex-col lg:overflow-visible",
            )}
          >
            {criteria.map((c) => {
              const letter = letters[c.id];
              const on = c.id === current?.id;
              return (
                <li key={c.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={on ? "step" : undefined}
                    onClick={() => setCurrentId(c.id)}
                    className={cn(
                      "focus-visible:ring-ring flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:outline-none lg:whitespace-normal",
                      on ? "border-primary bg-primary/10" : "hover:bg-accent",
                    )}
                  >
                    <span>
                      {c.isBonus ? "Bonus · " : ""}
                      {c.label}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 text-xs font-bold",
                        isLetter(letter)
                          ? "border-status-ready text-mint"
                          : "border-status-todo text-sun",
                      )}
                    >
                      {isLetter(letter) ? letter : "à noter"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Critère courant */}
        {current ? (
          <section aria-labelledby={`crit-${subjectId}`} className="min-w-0 space-y-2">
            <h4 id={`crit-${subjectId}`} className="font-heading text-base font-bold">
              {current.label}
            </h4>
            {init.reviews?.length &&
            markHistory(init.reviews.map((r) => ({ date: r.date, mark: r.marks[current.id] }))) ? (
              <p className="text-muted-foreground text-sm">
                Points d’étape :{" "}
                {markHistory(
                  init.reviews.map((r) => ({ date: r.date, mark: r.marks[current.id] })),
                )}
              </p>
            ) : null}
            <div
              ref={cardsRef}
              role="group"
              aria-label={`Paliers de ${current.label}`}
              hidden={isRendu}
              className={cn("grid-cols-4 gap-1.5", !isRendu && "grid")}
            >
              {current.levels.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Ce critère n’a pas de paliers : note-le depuis l’écran de correction classique.
                </p>
              ) : (
                current.levels.slice(0, 4).map((level, i) => {
                  const letter = letterOf(i) as string;
                  const on = f.values[`letter:${current.id}`] === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      data-palier
                      aria-pressed={on}
                      disabled={readOnly}
                      onClick={() => pick(letter)}
                      className={cn(
                        "focus-visible:ring-ring flex min-h-20 flex-col gap-1 rounded-xl border-[1.5px] p-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none disabled:opacity-70",
                        on ? "border-primary bg-primary/10" : "hover:bg-accent",
                      )}
                    >
                      <span className="font-heading text-xl leading-none font-bold">
                        {letter}
                        <span className="sr-only">
                          {" "}
                          : palier {i + 1} sur {current.levels.length}
                        </span>
                        {on ? (
                          <span className="ml-1 font-sans text-xs font-semibold">✓ choisi</span>
                        ) : null}
                      </span>
                      <span className="line-clamp-3 text-xs leading-snug" title={level.description}>
                        {level.description}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor={`note-${subjectId}-${current.id}`} className="text-sm font-medium">
                Tes notes sur ce critère (pour toi seule)
              </label>
              <Textarea
                id={`note-${subjectId}-${current.id}`}
                rows={4}
                disabled={readOnly}
                value={f.values[`note:${current.id}`] ?? ""}
                onChange={(e) => f.set(`note:${current.id}`, e.target.value)}
              />
              {conflictBox(`note:${current.id}`, "Cette note")}
            </div>
            {isRendu ? null : conflictBox(`letter:${current.id}`, "Cette lettre")}
          </section>
        ) : null}

        {/* Notes privées */}
        <aside aria-label="Notes privées" className="space-y-3 lg:self-start">
          <div className="space-y-1">
            <label htmlFor={`pad-${subjectId}`} className="text-sm font-medium">
              Bloc-notes {isGroup ? "du groupe" : isRendu ? "de la copie" : "de l’oral"}
            </label>
            <p className="text-sun text-xs font-semibold">Pour toi seule, jamais envoyé</p>
            <Textarea
              id={`pad-${subjectId}`}
              rows={5}
              disabled={readOnly}
              value={f.values.pad ?? ""}
              onChange={(e) => f.set("pad", e.target.value)}
            />
            {conflictBox("pad", "Le bloc-notes")}
          </div>
          {isGroup
            ? members.map((m) => (
                <div key={m.id} className="space-y-1">
                  <label htmlFor={`person-${subjectId}-${m.id}`} className="text-sm font-medium">
                    {m.name}
                  </label>
                  <Textarea
                    id={`person-${subjectId}-${m.id}`}
                    rows={4}
                    disabled={readOnly}
                    value={f.values[`person:${m.id}`] ?? ""}
                    onChange={(e) => f.set(`person:${m.id}`, e.target.value)}
                  />
                  {conflictBox(`person:${m.id}`, `La note de ${m.name}`)}
                </div>
              ))
            : null}
        </aside>
      </div>

      {/* Barre du bas */}
      <div
        className={cn(
          "sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-1 py-2",
          isRendu ? "bg-card -mx-4 mt-auto border-t px-4" : "bg-background rounded-lg border px-3",
        )}
      >
        <p className="text-sm font-semibold">
          {progress.scored}/{progress.total} critères
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const open = !showRecap;
            setShowRecap(open);
            if (open)
              setTimeout(() => {
                const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                recapRef.current?.scrollIntoView({
                  behavior: reduce ? "auto" : "smooth",
                  block: "start",
                });
                recapRef.current?.focus();
              }, 0);
          }}
        >
          {showRecap ? "Masquer le récapitulatif" : "Récapitulatif et note"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const open = !showTexts;
            setShowTexts(open);
            if (open)
              setTimeout(() => {
                const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                textsRef.current?.scrollIntoView({
                  behavior: reduce ? "auto" : "smooth",
                  block: "start",
                });
                textsRef.current?.querySelector<HTMLElement>("h4")?.focus();
              }, 0);
          }}
        >
          {showTexts ? "Masquer les textes" : "Textes à valider"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!afterOral && !isRendu && progress.state !== "complete"}
          title={
            !afterOral && !isRendu && progress.state !== "complete"
              ? "Actif une fois l’oral passé (ou toutes les lettres posées)."
              : undefined
          }
          onClick={() => {
            const open = !showRoute;
            setShowRoute(open);
            if (open)
              setTimeout(() => {
                const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                routeRef.current?.scrollIntoView({
                  behavior: reduce ? "auto" : "smooth",
                  block: "start",
                });
                routeRef.current?.querySelector<HTMLElement>("h4")?.focus();
              }, 0);
          }}
        >
          Répartir mes notes
        </Button>
        {onNext ? (
          <Button
            type="button"
            size="sm"
            className="ml-auto"
            disabled={nextPending}
            onClick={onNext}
          >
            {nextLabel === "Terminer l’oral" ? <Flag aria-hidden /> : <ChevronRight aria-hidden />}
            {nextLabel ?? "Groupe suivant"}
          </Button>
        ) : null}
      </div>

      {showTexts ? (
        <div ref={textsRef}>
          <OralTextsPanel
            moduleId={moduleId}
            assessmentId={assessmentId}
            subjectId={subjectId}
            isGroup={isGroup}
            criteria={criteria}
            letters={letters}
            fields={f}
            initialMeta={init.texts}
            moduleNames={init.moduleNames}
            members={members}
            criterionNotes={Object.fromEntries(
              criteria.map((c) => [c.id, f.values[`note:${c.id}`] ?? ""]),
            )}
            pad={f.values.pad ?? ""}
            readOnly={readOnly}
          />
        </div>
      ) : null}

      {showRoute ? (
        <div ref={routeRef}>
          <OralRoutePanel
            moduleId={moduleId}
            assessmentId={assessmentId}
            subjectId={subjectId}
            criteria={criteria}
            members={members}
            criterionNotes={Object.fromEntries(
              criteria.map((c) => [c.id, f.values[`note:${c.id}`] ?? ""]),
            )}
            personNotes={Object.fromEntries(
              members.map((m) => [m.id, f.values[`person:${m.id}`] ?? ""]),
            )}
            pad={f.values.pad ?? ""}
            routed={init.routed}
            isGroup={isGroup}
          />
        </div>
      ) : null}

      <details className="bg-card rounded-xl border p-3" hidden={isRendu}>
        <summary className="min-h-9 cursor-pointer font-semibold">
          Déposer le support (PDF)
          {init.support.length > 0
            ? ` · ${init.support.length} fichier${init.support.length > 1 ? "s" : ""} déposé${init.support.length > 1 ? "s" : ""}`
            : ""}
        </summary>
        <div className="pt-3">
          <SubmissionItems
            moduleId={moduleId}
            assessmentId={assessmentId}
            rows={[
              {
                owner: { kind: isGroup ? "group" : "student", id: subjectId },
                name: subjectName,
                items: init.support,
              },
            ]}
          />
        </div>
      </details>

      {showRecap ? (
        <section
          aria-labelledby={`recap-${subjectId}`}
          className="bg-card space-y-3 rounded-xl border p-4"
        >
          <h4
            id={`recap-${subjectId}`}
            ref={recapRef}
            tabIndex={-1}
            className="font-heading text-lg font-bold outline-none"
          >
            Récapitulatif
          </h4>
          <table className="w-full text-sm">
            <caption className="sr-only">Lettres et points par critère</caption>
            <thead>
              <tr className="text-muted-foreground border-b text-left">
                <th scope="col" className="p-1.5 font-medium">
                  Critère
                </th>
                <th scope="col" className="p-1.5 font-medium">
                  Lettre
                </th>
                <th scope="col" className="p-1.5 font-medium">
                  Points
                </th>
              </tr>
            </thead>
            <tbody>
              {result.perCriterion.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <th scope="row" className="p-1.5 text-left font-medium">
                    {r.label}
                  </th>
                  <td className="p-1.5">{r.letter ?? "—"}</td>
                  <td className="p-1.5">
                    {r.points === null ? "—" : `${fmt(r.points)} / ${fmt(r.max)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="font-heading text-xl font-bold">
            Total : {missing.length > 0 ? "—" : fmt(result.total)} / {fmt(result.maxScore)}
            {result.capped ? " (plafonné)" : ""}
          </p>

          {isGroup && missing.length === 0 ? (
            <div>
              <p className="text-sm font-semibold">
                {replaces ? "Ancienne note et nouvelle note" : "Note de chaque personne"}
              </p>
              <ul className="text-sm">
                {lines.map((l) => (
                  <li key={l.studentId}>
                    {l.name} : {ATTENDANCE_LABELS[l.attendance]}
                    {replaces ? ` · ${fmt(l.before)} → ${fmt(l.after)}` : ` → ${fmt(l.after)}`}
                    {replaces && l.changed ? " (change)" : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {replaces ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
              />
              Remplacer les notes publiées ?
            </label>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={blocked || pendingWrite}
              aria-describedby={blockedReason ? `why-${subjectId}` : undefined}
              onClick={write}
            >
              {pendingWrite ? "Écriture…" : writeLabel}
            </Button>
            <Button
              type="button"
              variant="outline"
              hidden={readOnly}
              disabled={pendingDiscard}
              onClick={discardDraft}
            >
              Abandonner le brouillon
            </Button>
          </div>
          {blockedReason ? (
            <p id={`why-${subjectId}`} className="text-sun text-sm">
              {blockedReason}
            </p>
          ) : null}
          {missingTexts.length > 0 && writeState.written ? (
            <p role="status" className="text-sun text-sm">
              Textes non validés, donc non écrits : {missingTexts.join(", ")}.
            </p>
          ) : null}
          <div role="status" aria-live="polite" className="text-sm">
            {writeState.written
              ? `Note écrite à ${writeState.at}. Rien n’est publié : la publication reste la tienne.`
              : ""}
          </div>
          {writeState.error ? (
            <p role="alert" className="text-destructive text-sm font-medium">
              {writeState.error}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
