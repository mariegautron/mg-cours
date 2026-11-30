"use client";

import { MakeupLink } from "@/components/assessments/makeup-link";
import { scaleToPoints, type ScaleBand } from "@/lib/assessments/score-scale";
import { CriterionExpectations } from "@/components/assessments/criterion-expectations";
import { checksKey, splitDescription } from "@/lib/assessments/expectations";
import { useOnline } from "@/lib/use-online";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import Link from "next/link";

import { ActionError } from "@/components/action-error";
import { PrivateMark } from "@/components/notebook/private-checkbox";
import { CommentField } from "@/components/assessments/comment-field";
import type { GradeFormState } from "@/app/(app)/modules/[id]/assessments/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  isAttendance,
  ATTENDANCE_HINTS,
  ATTENDANCE_LABELS,
  ATTENDANCE_VALUES,
  type Attendance,
  type MemberOverride,
} from "@/lib/assessments/attendance";
import {
  excusedGroupHint,
  groupAttendanceLabel,
  groupMemberValue,
} from "@/lib/assessments/attendance";
import { parseCriterionComments } from "@/lib/assessments/feedback";
import {
  adoptComment,
  parsePoints,
  similarAtSameLevel,
  similarLabel,
  type OtherCopy,
} from "@/lib/assessments/similar";
import {
  axisComment,
  axisCommentKey,
  criteriaToFillWithMiddle,
  levelForDigit,
  moveCriterion,
} from "@/lib/assessments/compact";
import { appendComment, findLevel, levelCommentBase, sortLevels } from "@/lib/assessments/levels";
import type { CriterionWithLevels, GridWithCriteria } from "@/lib/assessments/queries";
import {
  computeTotals,
  describeOverflow,
  formatNumber,
  groupByAxis,
  gradingProgress,
} from "@/lib/assessments/scoring";
import type { GradeContent } from "@/lib/assessments/merge";
import {
  AUTOSAVE_DELAY_MS,
  formSnapshot,
  shouldAutosave,
  type CopyStatus,
  type ObservationLine,
} from "@/lib/assessments/session";
import { DEFAULT_MAX_SCORE, toTwenty } from "@/lib/ynov/notation";
import { submissionSummary, type SubmissionLine } from "@/lib/projects/submission-items";
import type { Tables } from "@/types/db";
import { frTime } from "@/lib/fr-time";

type Action = (state: GradeFormState, formData: FormData) => Promise<GradeFormState>;

/** Ce que la session de correction peut demander à une copie. */
export interface CopyControls {
  isDirty: () => boolean;
  save: () => void;
}

interface MemberDraft {
  attendance: Attendance;
  justification: string;
}

export function GradeForm({
  id,
  action,
  title,
  grid,
  maxScore,
  grade,
  comments,
  autoValidatedIds = [],
  subject = null,
  focusCriterionId = null,
  observations = [],
  members,
  memberOverrides,
  theme = null,
  subtitle = null,
  onStatus,
  register,
  onNavigate,
  hasPrev = false,
  hasNext = false,
  overviewHref = null,
  others = [],
  submissions,
  absenceRule = "keep_group_grade",
  makeupHref = null,
  bonusScale = null,
  bonusEffectLine = null,
}: {
  /** Clé de la copie (identifiant de l'étudiant·e ou du groupe). */
  id: string;
  action: Action;
  title: string;
  grid: GridWithCriteria | null;
  /** Barème effectif de l'évaluation. */
  maxScore: number;
  grade?: Tables<"grade">;
  comments: Tables<"predefined_comment">[];
  /** Critères validés d'office pour cette évaluation : palier le plus haut, sans saisie. */
  autoValidatedIds?: string[];
  /** Matière courante (nom du module) : phrases de la même matière proposées en premier. */
  subject?: string | null;
  /** Vue « un critère pour toute la classe » : seul ce critère est affiché, le reste est conservé. */
  focusCriterionId?: string | null;
  /** Observations de cours (carnet) : consultation seulement. */
  observations?: ObservationLine[];
  /** Membres du groupe (note de groupe) : absence et pondération individuelle par membre. */
  members?: { id: string; name: string }[];
  memberOverrides?: Record<string, MemberOverride>;
  /** Thème du projet fil rouge du groupe (US-89), rappelé pendant la correction. */
  theme?: string | null;
  /** Sous le titre : « Rendu 4 sur 13 · 3 éléments reçus » (évaluation individuelle). */
  subtitle?: string | null;
  onStatus?: (id: string, status: CopyStatus) => void;
  register?: (id: string, controls: CopyControls | null) => void;
  onNavigate?: (direction: -1 | 1) => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  /** Titres des copies voisines (« ← Groupe 1 », « Groupe 3 → »). */
  prevLabel?: string | null;
  nextLabel?: string | null;
  /** Lien « Vue d'ensemble » (liste des copies de l'évaluation). */
  overviewHref?: string | null;
  /** Les autres copies de l'évaluation : « déjà noté chez les autres » (US-139). */
  others?: OtherCopy[];
  /** Rendu de la personne ou du groupe (US-146) ; `undefined` : pas de suivi des rendus. */
  submissions?: SubmissionLine[];
  /** Barème d'une note bonus de certification : le score saisi donne la note sur 20. */
  bonusScale?: ScaleBand[] | null;
  /** « Bonus certification : +x point(s) sur la moyenne » pour cette personne (note enregistrée). */
  bonusEffectLine?: string | null;
  /** Règle de l'école pour une absence excusée sur une note de groupe (US-162). */
  absenceRule?: "keep_group_grade" | "makeup";
  /** Rattrapage déjà préparé pour cette personne : « Voir son rattrapage ». */
  makeupHref?: string | null;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // Plusieurs formulaires par page (un par groupe ou par membre) : identifiants uniques.
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  // Anciennes sélections par identifiant : conservées (et décochables) tant que la note les porte.
  const linked = new Set(grade?.predefined_comment_ids ?? []);
  const legacyComments = comments.filter((c) => linked.has(c.id));
  // Saisies en cours (texte) : le total et les sous-totaux se recalculent à chaque frappe.
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries((grade?.scores as Record<string, number> | undefined) ?? {}).map(([id, n]) => [
        id,
        String(n),
      ]),
    ),
  );
  // Version de référence de cet onglet : sert à n'enregistrer que les champs réellement modifiés.
  const [base, setBase] = useState<GradeContent>(() => ({
    scores: Object.fromEntries(
      Object.entries((grade?.scores ?? {}) as Record<string, unknown>).filter(
        (e): e is [string, number] => typeof e[1] === "number",
      ),
    ),
    comments: parseCriterionComments(grade?.criterion_comments),
    strengths: grade?.strengths ?? null,
    progress: grade?.progress ?? null,
    feedback: grade?.feedback ?? null,
  }));
  const [directValue, setDirectValue] = useState(String(grade?.value ?? ""));
  const [rawScore, setRawScore] = useState(
    grade?.raw_score === null || grade?.raw_score === undefined ? "" : String(grade.raw_score),
  );
  const scaleResult = bonusScale ? scaleToPoints(bonusScale, rawScore) : null;
  // Commentaire structuré : un commentaire par critère, points forts, progrès, commentaire libre.
  const [criterionComments, setCriterionComments] = useState(() =>
    parseCriterionComments(grade?.criterion_comments),
  );
  const [strengths, setStrengths] = useState(grade?.strengths ?? "");
  const [progress, setProgress] = useState(grade?.progress ?? "");
  const [feedback, setFeedback] = useState(grade?.feedback ?? "");
  const [announcement, setAnnouncement] = useState("");
  // Vue compacte (US-140) : tous les critères en une page, paliers en pastilles.
  const [compact, setCompact] = useState(false);
  // « Un critère à la fois » (maquette CorrCopie) : critère affiché et heure du dernier enregistrement.
  const [stepId, setStepId] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [openComments, setOpenComments] = useState<Set<string>>(new Set());
  const compactRef = useRef<HTMLUListElement>(null);
  // Présence (note individuelle) et ajustements par membre (note de groupe).
  const isGroup = members !== undefined;
  const [attendance, setAttendance] = useState<Attendance>(grade?.attendance ?? "present");
  // Présence changée dans cet onglet depuis le dernier enregistrement confirmé : seule celle-ci est
  // envoyée comme un changement (sinon le serveur garde celle enregistrée, posée peut-être ailleurs).
  const [attendanceTouched, setAttendanceTouched] = useState(false);
  const [sentAttendance, setSentAttendance] = useState<string | null>(null);
  const [attendanceBase, setAttendanceBase] = useState<string>(grade?.attendance ?? "present");
  // Présences des membres telles que connues par CET onglet (dernier chargement ou enregistrement) :
  // le serveur n'écrit que celles changées ici, sans écraser une saisie faite ailleurs.
  const [memberBase, setMemberBase] = useState<
    Record<string, { attendance: string; justification: string }>
  >(() =>
    Object.fromEntries(
      (members ?? []).map((m) => {
        const o = memberOverrides?.[m.id];
        return [
          m.id,
          { attendance: o?.attendance ?? "present", justification: o?.justification ?? "" },
        ];
      }),
    ),
  );
  const [memberState, setMemberState] = useState<Record<string, MemberDraft>>(() =>
    Object.fromEntries(
      (members ?? []).map((m) => {
        const o = memberOverrides?.[m.id];
        return [
          m.id,
          {
            attendance: o?.attendance ?? "present",
            justification: o?.justification ?? "",
          },
        ];
      }),
    ),
  );
  const absent = !isGroup && attendance !== "present";
  const criteria = grid?.criteria ?? [];

  const numericScores = Object.fromEntries(
    Object.entries(inputs)
      .filter(([, v]) => v.trim() !== "" && Number.isFinite(Number(v.replace(",", "."))))
      .map(([key, v]) => [key, Number(v.replace(",", "."))]),
  );
  const scoringCriteria = criteria.map((c) => ({
    id: c.id,
    weight: c.weight,
    axisId: c.axis_id,
    isBonus: c.is_bonus,
  }));
  const totals = computeTotals(scoringCriteria, numericScores, { autoValidatedIds, maxScore });
  // Trois états : à corriger (rien), en cours (x/9 critères), corrigée (tous notés ou absence posée).
  const gp = gradingProgress(scoringCriteria, numericScores, autoValidatedIds);
  const corrected =
    absent ||
    (grid
      ? gp.state === "complete"
      : bonusScale
        ? scaleResult?.status === "ok"
        : directValue.trim() !== "");
  const scaled = totals.max !== totals.maxScore;
  const overflow = describeOverflow(totals);
  const groups = grid ? groupByAxis(grid.criteria, grid.axes) : [];
  const showAxes = !!grid && grid.axes.length > 0;

  // Enregistrement sans perte : une copie est « à enregistrer » tant que sa saisie diffère de la
  // dernière version enregistrée ; elle s'enregistre seule après un court délai sans modification.
  const snapshot = formSnapshot([
    inputs,
    directValue,
    rawScore,
    criterionComments,
    strengths,
    progress,
    feedback,
    attendance,
    memberState,
  ]);
  const [saved, setSaved] = useState(snapshot);
  const [submitted, setSubmitted] = useState(snapshot);
  const [lastState, setLastState] = useState(state);
  // Une réponse n'est prise en compte qu'une fois tous les envois terminés : une sauvegarde
  // automatique qui répond pendant qu'un envoi plus récent est en cours ne doit pas faire croire
  // que la saisie la plus récente est enregistrée.
  if (state !== lastState && !pending) {
    setLastState(state);
    if (state.saved) {
      if (state.base) setBase(state.base);
      if (state.attendanceBase && isAttendance(state.attendanceBase)) {
        // Présence gardée par le serveur (posée ailleurs) : l'onglet la reprend s'il ne l'a pas changée.
        if (!attendanceTouched) setAttendance(state.attendanceBase);
        // La présence envoyée est enregistrée : plus rien d'en attente, sauf un nouveau clic depuis.
        else if (attendance === sentAttendance) setAttendanceTouched(false);
        setAttendanceBase(state.attendanceBase);
      }
      if (state.memberBase) {
        const next = state.memberBase;
        // Une présence changée ailleurs (et gardée par le serveur) remplace l'affichage ici,
        // sauf si elle a été modifiée dans cet onglet depuis.
        setMemberState((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([sid, draft]) => {
              const old = memberBase[sid];
              const unchangedHere =
                !old ||
                (draft.attendance === old.attendance &&
                  (draft.justification ?? "") === (old.justification ?? ""));
              return [
                sid,
                unchangedHere && next[sid]
                  ? {
                      ...draft,
                      attendance: next[sid].attendance as typeof draft.attendance,
                      justification: next[sid].justification,
                    }
                  : draft,
              ];
            }),
          ),
        );
        setMemberBase(next);
      }
      setSaved(submitted);
      setSavedAt(frTime());
    }
  }
  const dirty = snapshot !== saved;
  const online = useOnline();
  // Une présence changée s'enregistre seule, même sans note (ex. excusé·e → présent·e).
  const ready =
    absent || grid || (!isGroup && attendanceTouched)
      ? true
      : bonusScale
        ? scaleResult?.status === "ok"
        : directValue.trim() !== "";

  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    // Copie modifiée ailleurs : on n'insiste pas, l'enseignante choisit de recharger.
    if (!shouldAutosave({ dirty, pending, ready: ready && !state.conflict, online })) return;
    const timer = setTimeout(() => formRef.current?.requestSubmit(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [snapshot, dirty, pending, ready, online, state.conflict]);

  const partialScored = gp.state === "partial" && !corrected ? gp.scored : -1;
  const partialTotal = gp.total;
  useEffect(() => {
    onStatus?.(id, {
      corrected,
      excused: !isGroup && attendance === "absent_excused",
      // Une copie sans note (pas de grille) ne bloque pas la sortie : elle n'a rien à enregistrer.
      dirty: dirty && ready,
      partial: partialScored >= 0 ? { scored: partialScored, total: partialTotal } : null,
    });
  }, [id, corrected, isGroup, attendance, dirty, ready, partialScored, partialTotal, onStatus]);

  useEffect(() => {
    if (!register) return;
    register(id, {
      isDirty: () => dirtyRef.current,
      save: () => formRef.current?.requestSubmit(),
    });
    return () => register(id, null);
  }, [id, register]);

  function subtotal(axisId: string | null): string | null {
    const a = totals.axes.find((x) => x.axisId === axisId);
    if (!a) return null;
    const bonus = a.bonusMax > 0 ? ` + ${formatNumber(a.bonusPoints)} de bonus` : "";
    return `${formatNumber(a.points)} / ${formatNumber(a.max)}${bonus}`;
  }

  function insertBase(c: CriterionWithLevels, text: string) {
    setCriterionComments((prev) => ({ ...prev, [c.id]: appendComment(prev[c.id] ?? "", text) }));
    setAnnouncement(`Description du palier insérée dans le commentaire de « ${c.label} ».`);
  }

  const phraseCriteria = criteria.map((c) => ({ id: c.id, label: c.label }));

  function expectationsBlock(c: CriterionWithLevels) {
    const items = splitDescription(c.description).items;
    if (items.length === 0) return null;
    return (
      <CriterionExpectations
        criterionId={c.id}
        label={c.label}
        items={items}
        value={criterionComments[checksKey(c.id)] ?? ""}
        onChange={(v) => setCriterionComments((prev) => ({ ...prev, [checksKey(c.id)]: v }))}
      />
    );
  }

  function criterionComment(c: CriterionWithLevels) {
    return (
      <CommentField
        name={`comment_${c.id}`}
        label={`Commentaire — ${c.label}`}
        value={criterionComments[c.id] ?? ""}
        onChange={(value) => setCriterionComments((prev) => ({ ...prev, [c.id]: value }))}
        phrases={comments}
        criteria={phraseCriteria}
        subject={subject}
        fixedCriterion={{ id: c.id, label: c.label }}
      />
    );
  }

  function levelField(c: CriterionWithLevels) {
    const current = inputs[c.id] ?? "";
    const numeric = current.trim() === "" ? null : Number(current.replace(",", "."));
    const selected = findLevel(c.levels, numeric);
    // Points enregistrés qui ne correspondent (plus) à aucun palier : proposés tels quels pour
    // qu'enregistrer la note ne les efface jamais.
    const orphan = numeric !== null && Number.isFinite(numeric) && !selected ? numeric : null;
    const base = levelCommentBase(c.label, selected);
    const similar = similarAtSameLevel({
      criterionId: c.id,
      points: parsePoints(current),
      others,
      currentId: id,
    });
    const name = `score_${c.id}`;
    const option = (
      value: string,
      checked: boolean,
      optionId: string,
      children: React.ReactNode,
    ) => (
      <label
        key={optionId}
        htmlFor={optionId}
        className="hover:bg-muted/50 has-[:checked]:border-primary flex cursor-pointer items-start gap-2 rounded-md border border-transparent p-1.5 text-sm"
      >
        <input
          id={optionId}
          type="radio"
          name={name}
          value={value}
          checked={checked}
          onChange={() => setInputs((prev) => ({ ...prev, [c.id]: value }))}
          className="mt-1"
        />
        <span>{children}</span>
      </label>
    );

    return (
      <fieldset key={c.id} className="space-y-1 sm:col-span-2">
        <legend className="text-sm font-medium">
          {c.label}{" "}
          <span className="text-muted-foreground">
            {c.is_bonus ? `(bonus, jusqu’à +${c.weight})` : `(/${c.weight})`}
          </span>
        </legend>
        {c.reference ? (
          <p className="text-muted-foreground text-xs">Référence : {c.reference}</p>
        ) : null}
        {/* Comparer un critère : paliers compacts à gauche, commentaire à droite (≥ 60 %). */}
        <div
          className={
            focusCriterionId ? "grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "space-y-1"
          }
        >
          <div className="space-y-1">
            <div className="space-y-0.5">
              {c.levels.map((l) =>
                option(
                  String(l.points),
                  selected?.id === l.id,
                  `${uid}-level_${l.id}`,
                  <>
                    <strong>{formatNumber(l.points)} pt</strong>
                    {l.description ? ` — ${l.description}` : ""}
                  </>,
                ),
              )}
              {orphan !== null
                ? option(
                    String(orphan),
                    true,
                    `${uid}-orphan_${c.id}`,
                    <>
                      <strong>{formatNumber(orphan)} pt</strong> — saisie précédente, hors des
                      paliers actuels
                    </>,
                  )
                : null}
              {option("", current.trim() === "", `${uid}-none_${c.id}`, "Pas encore noté")}
            </div>
            {base ? (
              <Button type="button" size="sm" variant="outline" onClick={() => insertBase(c, base)}>
                Insérer dans le commentaire
                <span className="sr-only"> la description du palier choisi pour {c.label}</span>
              </Button>
            ) : null}
          </div>
          <div className="min-w-0">{criterionComment(c)}</div>
        </div>
        {similar.length > 0 ? (
          <div className="space-y-1 rounded-md border border-dashed p-2 text-sm">
            <p className="font-medium">Déjà noté chez les autres</p>
            <ul className="space-y-1">
              {similar.map((entry) => (
                <li
                  key={entry.copyId}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-muted-foreground">{similarLabel(entry)}</span>
                  {entry.comment ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const next = adoptComment(criterionComments[c.id] ?? "", entry);
                        if (!next.changed) {
                          setAnnouncement(`Ce commentaire est déjà dans « ${c.label} ».`);
                          return;
                        }
                        setCriterionComments((prev) => ({ ...prev, [c.id]: next.comment }));
                        setAnnouncement(
                          `Commentaire de ${entry.title} repris pour « ${c.label} ».`,
                        );
                      }}
                    >
                      Même palier et commentaire
                      <span className="sr-only">
                        {" "}
                        de {entry.title} pour {c.label}
                      </span>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </fieldset>
    );
  }

  function criterionField(c: CriterionWithLevels) {
    const validated = !c.is_bonus && autoValidatedIds.includes(c.id);
    const hintId = `${uid}-hint_${c.id}`;
    if (!validated && c.levels.length > 0) return levelField(c);
    return (
      <div key={c.id} className="space-y-1">
        {validated ? (
          <>
            <p className="text-sm leading-none font-medium">
              {c.label} <span className="text-muted-foreground">(/{c.weight})</span>
            </p>
            <p className="text-sm">
              Validé d’office : {formatNumber(c.weight)} / {formatNumber(c.weight)}
            </p>
          </>
        ) : (
          <>
            <Label htmlFor={`${uid}-score_${c.id}`}>
              {c.label}{" "}
              <span className="text-muted-foreground">
                {c.is_bonus ? `(bonus, jusqu’à +${c.weight})` : `(/${c.weight})`}
              </span>
            </Label>
            <Input
              id={`${uid}-score_${c.id}`}
              name={`score_${c.id}`}
              type="number"
              step="0.5"
              min={0}
              max={c.weight}
              value={inputs[c.id] ?? ""}
              onChange={(e) => setInputs((prev) => ({ ...prev, [c.id]: e.target.value }))}
              aria-describedby={c.reference ? hintId : undefined}
            />
          </>
        )}
        {c.reference ? (
          <p id={hintId} className="text-muted-foreground text-xs">
            Référence : {c.reference}
          </p>
        ) : null}
        {splitDescription(c.description).text ? (
          <details>
            <summary className="text-muted-foreground cursor-pointer text-xs">
              Voir le barème
            </summary>
            <p className="text-muted-foreground mt-1 text-xs whitespace-pre-wrap">
              {splitDescription(c.description).text}
            </p>
          </details>
        ) : null}
        {expectationsBlock(c)}
        {criterionComment(c)}
      </div>
    );
  }

  function setLevel(c: CriterionWithLevels, points: number) {
    setInputs((prev) => ({ ...prev, [c.id]: String(points) }));
    setAnnouncement(`${c.label} : ${formatNumber(points)} point${points > 1 ? "s" : ""}.`);
  }

  function fillMiddle() {
    const todo = criteriaToFillWithMiddle(criteria, inputs, autoValidatedIds);
    if (todo.length === 0) {
      setAnnouncement("Rien à remplir : tous les critères à paliers ont déjà une note.");
      return;
    }
    setInputs((prev) => ({
      ...prev,
      ...Object.fromEntries(todo.map((t) => [t.id, String(t.points)])),
    }));
    setAnnouncement(`${todo.length} critère${todo.length > 1 ? "s" : ""} mis au palier moyen.`);
  }

  function toggleComment(id: string) {
    setOpenComments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Clavier de la vue compacte : ↑ ↓ changent de critère, un chiffre choisit le palier, C ouvre le commentaire. */
  function onCompactKeyDown(e: React.KeyboardEvent<HTMLUListElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement;
    if (
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLInputElement && target.type !== "radio")
    ) {
      return;
    }
    const rows = Array.from(
      compactRef.current?.querySelectorAll<HTMLElement>("[data-crit-row]") ?? [],
    );
    const index = rows.findIndex((r) => r.contains(target));
    if (index === -1) return;
    const next = moveCriterion(index, e.key, rows.length);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (next !== null) {
        const row = rows[next];
        row
          .querySelector<HTMLElement>(
            "input[type=radio]:checked, input[type=radio], input[type=number]",
          )
          ?.focus();
      }
      return;
    }
    const criterion = criteria.find((c) => c.id === rows[index].dataset.critRow);
    if (!criterion) return;
    if (e.key.toLowerCase() === "c") {
      e.preventDefault();
      setOpenComments((prev) => new Set(prev).add(criterion.id));
      setTimeout(() => document.getElementById(`${uid}-cm-${criterion.id}`)?.focus(), 0);
      return;
    }
    const level = levelForDigit(criterion.levels, e.key);
    if (level && !(!criterion.is_bonus && autoValidatedIds.includes(criterion.id))) {
      e.preventDefault();
      setLevel(criterion, level.points);
    }
  }

  function compactRow(c: CriterionWithLevels) {
    const validated = !c.is_bonus && autoValidatedIds.includes(c.id);
    const current = inputs[c.id] ?? "";
    const numeric = current.trim() === "" ? null : Number(current.replace(",", "."));
    const selected = findLevel(c.levels, numeric);
    const orphan =
      numeric !== null && Number.isFinite(numeric) && !selected && c.levels.length > 0
        ? numeric
        : null;
    const comment = criterionComments[c.id] ?? "";
    const commentOpen = openComments.has(c.id) || comment.trim() !== "";
    const labelId = `${uid}-ct-${c.id}`;
    const pill =
      "has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-ring hover:bg-muted flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-medium has-[:focus-visible]:ring-2";
    return (
      <li key={c.id} data-crit-row={c.id} className="space-y-2 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span id={labelId} className="font-medium">
            {c.label}{" "}
            <span className="text-muted-foreground text-sm font-normal">
              {c.is_bonus
                ? `(bonus, jusqu’à +${c.weight})`
                : `(${c.weight} point${c.weight > 1 ? "s" : ""})`}
            </span>
          </span>
          {validated ? (
            <span className="text-sm">
              Validé d’office : {formatNumber(c.weight)} / {formatNumber(c.weight)}
            </span>
          ) : c.levels.length > 0 ? (
            <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
              {sortLevels(c.levels).map((l) => (
                <label key={l.id} className={pill}>
                  <input
                    type="radio"
                    name={`score_${c.id}`}
                    value={String(l.points)}
                    checked={selected?.id === l.id}
                    onChange={() => setLevel(c, l.points)}
                    className="sr-only"
                  />
                  {formatNumber(l.points)}
                  <span className="sr-only"> point{l.points > 1 ? "s" : ""}</span>
                </label>
              ))}
              {orphan !== null ? (
                <label className={pill}>
                  <input
                    type="radio"
                    name={`score_${c.id}`}
                    value={String(orphan)}
                    checked
                    readOnly
                    className="sr-only"
                  />
                  {formatNumber(orphan)}
                  <span className="sr-only">
                    {" "}
                    point{orphan > 1 ? "s" : ""} (hors des paliers actuels)
                  </span>
                </label>
              ) : null}
              <label className={pill}>
                <input
                  type="radio"
                  name={`score_${c.id}`}
                  value=""
                  checked={current.trim() === ""}
                  onChange={() => setInputs((prev) => ({ ...prev, [c.id]: "" }))}
                  className="sr-only"
                />
                —<span className="sr-only"> pas encore noté</span>
              </label>
            </div>
          ) : (
            <Input
              name={`score_${c.id}`}
              type="number"
              step="0.5"
              min={0}
              max={c.weight}
              value={current}
              aria-labelledby={labelId}
              onChange={(e) => setInputs((prev) => ({ ...prev, [c.id]: e.target.value }))}
              className="w-24"
            />
          )}
        </div>
        {expectationsBlock(c)}
        {commentOpen ? (
          <Input
            id={`${uid}-cm-${c.id}`}
            name={`comment_${c.id}`}
            aria-label={`Commentaire — ${c.label}`}
            value={comment}
            maxLength={4000}
            autoComplete="off"
            onChange={(e) => setCriterionComments((prev) => ({ ...prev, [c.id]: e.target.value }))}
          />
        ) : (
          <>
            <input type="hidden" name={`comment_${c.id}`} value={comment} />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-expanded={false}
              onClick={() => toggleComment(c.id)}
            >
              + commentaire<span className="sr-only"> pour {c.label}</span>
            </Button>
          </>
        )}
      </li>
    );
  }

  function compactView() {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" variant="secondary" onClick={fillMiddle}>
            Mettre les critères non notés au palier moyen
          </Button>
        </div>
        <ul ref={compactRef} onKeyDown={onCompactKeyDown} className="divide-y">
          {groups.flatMap((group) => {
            const axisId = group.axis?.id ?? null;
            const head = showAxes ? (
              <li key={`head-${axisId ?? "none"}`} className="pt-3 pb-1">
                <p className="text-sm font-semibold">
                  {group.axis?.label ?? "Autres critères"}
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    — sous-total : {subtotal(axisId)}
                  </span>
                </p>
              </li>
            ) : null;
            const foot =
              showAxes && axisId ? (
                <li key={`axis-${axisId}`} className="space-y-1 py-3">
                  <Label htmlFor={`${uid}-axis-${axisId}`}>
                    Un mot pour tout l’axe « {group.axis?.label} »
                  </Label>
                  <Textarea
                    id={`${uid}-axis-${axisId}`}
                    name={`comment_${axisCommentKey(axisId)}`}
                    value={axisComment(criterionComments, axisId)}
                    maxLength={4000}
                    rows={3}
                    className="min-h-20 w-full"
                    onChange={(e) =>
                      setCriterionComments((prev) => ({
                        ...prev,
                        [axisCommentKey(axisId)]: e.target.value,
                      }))
                    }
                  />
                  <p className="text-muted-foreground text-xs">
                    Le commentaire par axe suffit souvent : celui par critère reste facultatif.
                  </p>
                </li>
              ) : null;
            return [head, ...group.criteria.map(compactRow), foot].filter(Boolean);
          })}
        </ul>
      </div>
    );
  }

  // Commentaires d'axe conservés et renvoyés quand la vue compacte n'est pas affichée.
  const hiddenAxisComments = grid
    ? grid.axes.map((a) => (
        <input
          key={a.id}
          type="hidden"
          name={`comment_${axisCommentKey(a.id)}`}
          value={axisComment(criterionComments, a.id)}
        />
      ))
    : null;

  // Jamais de faux 0 : « — » tant que rien n'est posé ; « excusé·e » pour une absence excusée.
  const totalEmpty =
    !isGroup && attendance === "absent_excused"
      ? "excusé·e : hors moyenne"
      : !absent &&
          (grid
            ? gp.state === "none"
            : bonusScale
              ? scaleResult?.status !== "ok"
              : directValue.trim() === "")
        ? "pas encore notée"
        : null;
  // Sans grille ni barème bonus, le total est la note saisie directement (jamais un faux 0 / 20
  // calculé sur des critères qui n'existent pas).
  const directTotal = !grid && !bonusScale ? Number(directValue.trim().replace(",", ".")) : NaN;
  const shownValue = Number.isFinite(directTotal) ? directTotal : totals.value;
  const inProgressNote =
    grid && !absent && gp.state === "partial"
      ? `en cours (${gp.scored}/${gp.total} critères)`
      : null;

  // Pas de « Total : 0 / 20 » (ni de reste d'une ancienne note) quand la copie n'a pas de note.
  const totalLine =
    totalEmpty || !grid ? null : (
      <p className="text-muted-foreground text-sm" aria-live={compact ? "polite" : undefined}>
        Total : {formatNumber(totals.base)} / {formatNumber(totals.max)}
        {totals.bonus > 0 ? ` + ${formatNumber(totals.bonus)} de bonus` : ""}
        {scaled || totals.capped
          ? ` → ${formatNumber(totals.value)} / ${formatNumber(totals.maxScore)}`
          : ""}
        {overflow ? ` (${overflow})` : ""}
      </p>
    );

  // Saisie des critères non affichés (vue par critère, ou copie absente) : conservée et renvoyée.
  const hiddenCriteria = (exceptId: string | null) =>
    criteria
      .filter((c) => c.id !== exceptId)
      .map((c) => (
        <span key={c.id} hidden>
          {inputs[c.id] !== undefined && inputs[c.id].trim() !== "" ? (
            <input type="hidden" name={`score_${c.id}`} value={inputs[c.id]} />
          ) : null}
          <input type="hidden" name={`comment_${c.id}`} value={criterionComments[c.id] ?? ""} />
        </span>
      ));

  // Les présences ne sont envoyées que si elles ont changé dans CET onglet : un enregistrement
  // d'un commentaire ne réécrit jamais les présences (posées peut-être ailleurs entre-temps).
  const membersChanged = Object.entries(memberState).some(([sid, st]) => {
    const b = memberBase[sid];
    return (
      !b || st.attendance !== b.attendance || (st.justification ?? "") !== (b.justification ?? "")
    );
  });

  const hiddenMembers = members ? (
    <>
      {membersChanged ? <input type="hidden" name="memberOverrides" value="1" /> : null}
      {members.map((m) => {
        const st = memberState[m.id];
        return (
          <span key={m.id} hidden>
            <input type="hidden" name={`member_${m.id}_attendance`} value={st.attendance} />
            {st.attendance === "present" ? (
              <>
                <input
                  type="hidden"
                  name={`member_${m.id}_justification`}
                  value={st.justification}
                />
              </>
            ) : null}
          </span>
        );
      })}
    </>
  ) : null;

  function membersFieldset(list: { id: string; name: string }[]) {
    const update = (id: string, patch: Partial<MemberDraft>) =>
      setMemberState((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    return (
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Membres du groupe : qui a fait quoi ?</legend>
        <p className="text-muted-foreground text-xs">
          « Absent·e · 0 » : la note est 0. « {groupAttendanceLabel("absent_excused", absenceRule)}{" "}
          » : {excusedGroupHint(absenceRule).toLowerCase()} Les points ne sont jamais retirés à une
          personne : un mot pour elle, facultatif, ne change pas la note.{" "}
          <Link href="/settings#school-rules" className="underline underline-offset-2">
            Changer la règle de l’école
          </Link>
        </p>
        {membersChanged ? <input type="hidden" name="memberOverrides" value="1" /> : null}
        <ul className="space-y-3">
          {list.map((m) => {
            const st = memberState[m.id];
            const finalValue = groupMemberValue(
              shownValue,
              maxScore,
              { attendance: st.attendance },
              absenceRule,
            );
            return (
              <li key={m.id} className="space-y-2 rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{m.name}</p>
                  <p className="text-sm" aria-live="polite">
                    <strong>{finalValue === null ? "—" : formatNumber(finalValue)}</strong>
                    <span className="text-muted-foreground">
                      {" "}
                      {st.attendance === "absent_unexcused"
                        ? "· absent·e : 0"
                        : st.attendance === "absent_excused"
                          ? finalValue === null
                            ? "· pas de note, rattrapage"
                            : "· note de groupe gardée"
                          : "· = note de groupe"}
                    </span>
                  </p>
                </div>
                <div
                  role="radiogroup"
                  aria-label={`Présence de ${m.name}`}
                  className="flex flex-wrap gap-2"
                >
                  {ATTENDANCE_VALUES.map((value) => (
                    <label
                      key={value}
                      className="has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-ring hover:bg-muted flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-sm font-medium has-[:focus-visible]:ring-2"
                    >
                      <input
                        type="radio"
                        name={`member_${m.id}_attendance`}
                        value={value}
                        checked={st.attendance === value}
                        onChange={() => update(m.id, { attendance: value })}
                        className="sr-only"
                      />
                      {groupAttendanceLabel(value, absenceRule)}
                    </label>
                  ))}
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${uid}-why_${m.id}`}>
                    Un mot pour {m.name} (facultatif, elle ou il le lira ; la note ne change pas)
                  </Label>
                  <Textarea
                    id={`${uid}-why_${m.id}`}
                    name={`member_${m.id}_justification`}
                    value={st.justification}
                    maxLength={1000}
                    rows={3}
                    className="min-h-20 w-full"
                    onChange={(e) => update(m.id, { justification: e.target.value })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </fieldset>
    );
  }

  const focused = grid && focusCriterionId ? criteria.find((c) => c.id === focusCriterionId) : null;
  const ordered = groups.flatMap((g) => g.criteria);
  const stepIndex = Math.max(
    0,
    ordered.findIndex((c) => c.id === stepId),
  );
  const step = ordered[stepIndex] ?? null;

  function pointsPill(c: CriterionWithLevels) {
    const v = inputs[c.id];
    if (!c.is_bonus && autoValidatedIds.includes(c.id))
      return { label: formatNumber(c.weight), tone: "ok" };
    if (v === undefined || v.trim() === "") return { label: "à noter", tone: "warn" };
    return { label: formatNumber(Number(v.replace(",", "."))), tone: "wip" };
  }

  /** Autres copies notées au même palier pour ce critère (reprise du commentaire en un clic). */
  function similarBlock(c: CriterionWithLevels) {
    const similar = similarAtSameLevel({
      criterionId: c.id,
      points: parsePoints(inputs[c.id] ?? ""),
      others,
      currentId: id,
    });
    if (similar.length === 0) return null;
    return (
      <div className="space-y-2 rounded-xl border border-dashed p-3 text-sm">
        <p className="font-semibold">Déjà noté chez les autres</p>
        <ul className="space-y-1.5">
          {similar.map((entry) => (
            <li key={entry.copyId} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">{similarLabel(entry)}</span>
              {entry.comment ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = adoptComment(criterionComments[c.id] ?? "", entry);
                    if (!next.changed) {
                      setAnnouncement(`Ce commentaire est déjà dans « ${c.label} ».`);
                      return;
                    }
                    setCriterionComments((prev) => ({ ...prev, [c.id]: next.comment }));
                    setAnnouncement(`Commentaire de ${entry.title} repris pour « ${c.label} ».`);
                  }}
                >
                  Même palier et commentaire
                  <span className="sr-only">
                    {" "}
                    de {entry.title} pour {c.label}
                  </span>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  /** Critère affiché en grand : paliers en cartes, commentaire, phrases, déjà noté chez les autres. */
  function stepCard(c: CriterionWithLevels, index: number) {
    const validated = !c.is_bonus && autoValidatedIds.includes(c.id);
    const current = inputs[c.id] ?? "";
    const numeric = current.trim() === "" ? null : Number(current.replace(",", "."));
    const selected = findLevel(c.levels, numeric);
    const orphan = numeric !== null && Number.isFinite(numeric) && !selected ? numeric : null;
    const base = levelCommentBase(c.label, selected);
    const name = `score_${c.id}`;
    const card =
      "has-[:focus-visible]:ring-ring flex min-h-24 cursor-pointer flex-col gap-1.5 rounded-xl border-[1.5px] p-3.5 has-[:focus-visible]:ring-2";
    return (
      <section
        aria-labelledby={`${uid}-step-title`}
        className="bg-card space-y-4 rounded-xl border p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={`${uid}-step-title`} className="text-sm font-semibold">
            {c.label}
          </h2>
          <span className="text-muted-foreground text-sm">
            {c.is_bonus
              ? `bonus, jusqu’à +${c.weight}`
              : `${c.weight} point${c.weight > 1 ? "s" : ""}`}{" "}
            · critère {index + 1} sur {ordered.length}
          </span>
        </div>
        {c.reference ? (
          <p className="text-muted-foreground text-xs">Référence : {c.reference}</p>
        ) : null}

        {validated ? (
          <p className="text-sm">
            Validé d’office : {formatNumber(c.weight)} / {formatNumber(c.weight)}
          </p>
        ) : c.levels.length > 0 ? (
          <fieldset>
            <legend className="sr-only">Palier atteint pour {c.label}</legend>
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              {sortLevels(c.levels).map((l) => {
                const on = selected?.id === l.id;
                return (
                  <label
                    key={l.id}
                    className={`${card} ${on ? "border-primary bg-primary/10" : "hover:bg-accent"}`}
                  >
                    <input
                      type="radio"
                      name={name}
                      value={String(l.points)}
                      checked={on}
                      onChange={() => setLevel(c, l.points)}
                      className="sr-only"
                    />
                    <span className="font-heading text-2xl font-bold">
                      {formatNumber(l.points)}{" "}
                      <span className="text-muted-foreground text-sm font-normal">
                        pt{l.points > 1 ? "s" : ""}
                      </span>
                    </span>
                    <span className="text-sm">{l.description}</span>
                    {on ? (
                      <span className="bg-primary/20 text-primary mt-auto w-fit rounded-full px-2.5 py-0.5 text-xs font-bold">
                        ✓ Choisi
                      </span>
                    ) : null}
                  </label>
                );
              })}
              {orphan !== null ? (
                <label className={`${card} border-primary bg-primary/10`}>
                  <input
                    type="radio"
                    name={name}
                    value={String(orphan)}
                    checked
                    readOnly
                    className="sr-only"
                  />
                  <span className="font-heading text-2xl font-bold">{formatNumber(orphan)} pt</span>
                  <span className="text-sm">Saisie précédente, hors des paliers actuels</span>
                </label>
              ) : null}
            </div>
            {/* « Pas encore noté » : l'état par défaut, dit en texte (plus une 5e tuile à côté des paliers). */}
            {current.trim() === "" ? (
              <p className="text-muted-foreground mt-2 text-sm">Pas encore noté</p>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mt-2"
                onClick={() => {
                  setInputs((prev) => ({ ...prev, [c.id]: "" }));
                  setAnnouncement(`Palier effacé pour « ${c.label} » : pas encore noté.`);
                }}
              >
                Effacer le palier<span className="sr-only"> de {c.label}</span>
              </Button>
            )}
            {base ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => insertBase(c, base)}
              >
                Insérer dans le commentaire
                <span className="sr-only"> la description du palier choisi pour {c.label}</span>
              </Button>
            ) : null}
          </fieldset>
        ) : (
          <div className="space-y-1">
            <Label htmlFor={`${uid}-score_${c.id}`}>Points (de 0 à {c.weight})</Label>
            <Input
              id={`${uid}-score_${c.id}`}
              name={name}
              type="number"
              step="0.5"
              min={0}
              max={c.weight}
              value={current}
              aria-label={`${c.label} (/${c.weight})`}
              onChange={(e) => setInputs((prev) => ({ ...prev, [c.id]: e.target.value }))}
              className="w-28"
            />
          </div>
        )}

        {splitDescription(c.description).text ? (
          <details>
            <summary className="text-muted-foreground cursor-pointer text-xs">
              Voir le barème
            </summary>
            <p className="text-muted-foreground mt-1 text-xs whitespace-pre-wrap">
              {splitDescription(c.description).text}
            </p>
          </details>
        ) : null}
        {expectationsBlock(c)}
        {criterionComment(c)}
        {similarBlock(c)}

        <div className="flex flex-wrap justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={index === 0}
            onClick={() => setStepId(ordered[index - 1].id)}
          >
            ← Critère précédent
          </Button>
          <Button
            type="button"
            disabled={index === ordered.length - 1}
            onClick={() => setStepId(ordered[index + 1].id)}
          >
            Critère suivant →
          </Button>
        </div>
      </section>
    );
  }

  const attendanceFieldset = isGroup ? null : (
    <fieldset className="bg-card space-y-1.5 rounded-xl border p-4 shadow-sm">
      <legend className="font-heading px-1 text-base font-bold">Présence</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {ATTENDANCE_VALUES.map((value) => (
          <label key={value} className="flex min-h-9 items-center gap-2 text-sm">
            <input
              type="radio"
              name="attendance"
              value={value}
              checked={attendance === value}
              onChange={() => {
                setAttendance(value);
                setAttendanceTouched(true);
              }}
            />
            {ATTENDANCE_LABELS[value]}
          </label>
        ))}
      </div>
      {ATTENDANCE_HINTS[attendance] ? (
        <p className="text-muted-foreground text-xs">
          {ATTENDANCE_HINTS[attendance]}{" "}
          {attendance === "absent_excused" ? <MakeupLink href={makeupHref} /> : null}
        </p>
      ) : null}
    </fieldset>
  );

  const totalCard = (
    <section aria-labelledby={`${uid}-total`} className="bg-card rounded-xl border p-4 shadow-sm">
      <h2 id={`${uid}-total`} className="mb-1 text-sm font-semibold">
        Total en direct
      </h2>
      <p className="font-heading text-4xl font-bold" aria-live="polite">
        {totalEmpty ? (
          <>
            <span aria-hidden>—</span>
            <span className="sr-only">Pas de note</span>{" "}
            <span className="text-muted-foreground text-base font-normal">{totalEmpty}</span>
          </>
        ) : (
          <>
            {formatNumber(shownValue)}{" "}
            <span className="text-muted-foreground text-lg font-normal">
              / {formatNumber(totals.maxScore)}
            </span>
          </>
        )}
      </p>
      {inProgressNote ? (
        <p className="text-sun text-[0.8125rem] font-semibold">{inProgressNote}</p>
      ) : null}
      {/* Rien à détailler (ni « 0 / 20 ») tant qu'aucun critère n'est noté. */}
      <p className="text-muted-foreground text-[0.8125rem]" hidden={!!totalEmpty || !grid}>
        {showAxes
          ? groups
              .map((g) => `${g.axis?.label ?? "Autres"} ${subtotal(g.axis?.id ?? null)}`)
              .join(" · ")
          : `${formatNumber(totals.base)} / ${formatNumber(totals.max)}${totals.bonus > 0 ? ` + ${formatNumber(totals.bonus)} de bonus` : ""}`}
        {overflow ? ` · ${overflow}` : ""}
        {totals.capped ? ` · plafonné à ${formatNumber(totals.maxScore)}` : ""}
      </p>
    </section>
  );

  // Bande « Rendu » (maquette IndCopie) : sur toute la largeur, avant les critères.
  const submissionsCard =
    submissions !== undefined ? (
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
            {overviewHref ? (
              <a
                href={`${overviewHref.split("#")[0]}#rendus`}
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
    ) : null;

  const observationsCard =
    observations.length > 0 ? (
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
                  {new Date(o.createdAt).toLocaleDateString("fr-FR")}
                  {observations.some((x) => x.studentId !== o.studentId)
                    ? ` · ${o.studentName}`
                    : ""}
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
    ) : null;

  const bilanCard = (
    <section
      aria-labelledby={`${uid}-bilan`}
      className="bg-card space-y-3 rounded-xl border p-4 shadow-sm"
    >
      <h2 id={`${uid}-bilan`} className="text-sm font-semibold">
        Bilan
      </h2>
      <CommentField
        name="strengths"
        label="Points forts"
        value={strengths}
        onChange={setStrengths}
        phrases={comments}
        criteria={phraseCriteria}
        subject={subject}
        categories={["positive"]}
      />
      <CommentField
        name="progress"
        label="Progrès"
        value={progress}
        onChange={setProgress}
        phrases={comments}
        criteria={phraseCriteria}
        subject={subject}
        categories={["advice", "negative"]}
      />
      <CommentField
        name="feedback"
        label="Commentaire libre"
        value={feedback}
        onChange={setFeedback}
        phrases={comments}
        criteria={phraseCriteria}
        subject={subject}
      />
    </section>
  );

  // Cases d'attendus des critères non affichés : conservées et renvoyées.
  const hiddenChecks = (exceptId: string | null) =>
    criteria
      .filter((c) => c.id !== exceptId && criterionComments[checksKey(c.id)])
      .map((c) => (
        <input
          key={c.id}
          type="hidden"
          name={`checks_${c.id}`}
          value={criterionComments[checksKey(c.id)] ?? ""}
        />
      ));

  const statusPill = (
    <span role="status" className="text-sm">
      {!online && dirty ? (
        <span className="border-status-blocking bg-muted text-coral rounded-full border px-3 py-1 text-xs font-bold">
          Hors connexion · 1 copie en attente
        </span>
      ) : pending ? (
        <span className="border-status-published bg-muted text-sky inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold">
          <span
            aria-hidden
            className="size-3 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
          />
          Enregistrement…
        </span>
      ) : dirty && state.error ? (
        <span className="border-status-todo bg-muted text-sun inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold">
          ! Pas enregistré
          <button
            type="button"
            className="focus-visible:ring-ring/50 min-h-6 rounded underline underline-offset-2 focus-visible:ring-3"
            onClick={() => formRef.current?.requestSubmit()}
          >
            Réessayer
          </button>
        </span>
      ) : dirty && !ready ? (
        // Sans grille, rien ne part tant qu'il n'y a pas de note : on le dit (plus de bouton Enregistrer).
        <span className="border-status-todo bg-muted text-sun rounded-full border px-3 py-1 text-xs font-bold">
          Note manquante : rien n’est enregistré
        </span>
      ) : dirty ? (
        <span className="border-status-todo bg-muted text-sun rounded-full border px-3 py-1 text-xs font-bold">
          Modifications non enregistrées
        </span>
      ) : savedAt ? (
        <span className="border-status-ready bg-muted text-mint rounded-full border px-3 py-1 text-xs font-bold">
          Enregistré à {savedAt}
        </span>
      ) : null}
    </span>
  );

  return (
    <form
      ref={formRef}
      id={`copy-${id}`}
      action={formAction}
      noValidate
      onSubmit={(e) => {
        if (!navigator.onLine) {
          e.preventDefault();
          return;
        }
        setSubmitted(snapshot);
        setSentAttendance(attendance);
      }}
      onKeyDown={(e) => {
        // Une flèche sur un groupe de paliers déplace le focus sans choisir : un palier n'est posé
        // qu'après un geste explicite (clic, Espace, chiffre), jamais par une simple navigation.
        const radio = e.target;
        if (
          radio instanceof HTMLInputElement &&
          radio.type === "radio" &&
          !e.defaultPrevented &&
          !e.altKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey &&
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
        ) {
          e.preventDefault();
          const group = Array.from(
            formRef.current?.querySelectorAll<HTMLInputElement>(
              `input[type="radio"][name="${CSS.escape(radio.name)}"]`,
            ) ?? [],
          );
          const step = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
          const next = group[(group.indexOf(radio) + step + group.length) % group.length];
          next?.focus();
          return;
        }
        // Alt + ← / → : copie précédente / suivante, sans quitter le clavier.
        if (!onNavigate || !e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === "ArrowLeft" && hasPrev) {
          e.preventDefault();
          onNavigate(-1);
        } else if (e.key === "ArrowRight" && hasNext) {
          e.preventDefault();
          onNavigate(1);
        }
      }}
      aria-labelledby={`copy-${id}-title`}
      className="space-y-3"
    >
      <input type="hidden" name="base" value={JSON.stringify(base)} />
      {!isGroup ? (
        <>
          <input type="hidden" name="attendanceBase" value={attendanceBase} />
          <input type="hidden" name="attendanceChanged" value={attendanceTouched ? "1" : "0"} />
        </>
      ) : null}
      {isGroup ? (
        <input type="hidden" name="memberBase" value={JSON.stringify(memberBase)} />
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`copy-${id}-title`} tabIndex={-1} className="text-sm font-semibold outline-none">
            {title}
          </h3>
          {grade?.value !== undefined && grade?.value !== null ? (
            <p className="text-muted-foreground text-sm">
              Note actuelle : {formatNumber(grade.value)} / {formatNumber(maxScore)}
              {maxScore !== DEFAULT_MAX_SCORE
                ? ` (soit ${formatNumber(toTwenty(grade.value, maxScore))}/20)`
                : ""}
            </p>
          ) : null}
          {subtitle ? <p className="text-muted-foreground text-sm">{subtitle}</p> : null}
          {theme ? <p className="text-sm">Thème : {theme}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {overviewHref ? (
            <Button asChild variant="outline">
              <a href={overviewHref}>Vue d’ensemble</a>
            </Button>
          ) : null}
        </div>
      </div>

      {grid?.description?.trim() && !focused ? (
        <details className="bg-muted/40 rounded-xl border p-3">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
            Rappels pédagogiques de la grille
          </summary>
          <p className="text-sm whitespace-pre-wrap">{grid.description.trim()}</p>
        </details>
      ) : null}

      {focused ? (
        <div className="space-y-4">
          {absent ? (
            <p className="text-sm">
              {ATTENDANCE_LABELS[attendance]}. {ATTENDANCE_HINTS[attendance]}{" "}
              {attendance === "absent_excused" ? <MakeupLink href={makeupHref} /> : null}
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">{criterionField(focused)}</div>
              {totalLine}
            </>
          )}
          {isGroup ? null : <input type="hidden" name="attendance" value={attendance} />}
          {hiddenCriteria(absent ? null : focused.id)}
          {hiddenChecks(absent ? null : focused.id)}
          {hiddenAxisComments}
          <input type="hidden" name="strengths" value={strengths} />
          <input type="hidden" name="progress" value={progress} />
          <input type="hidden" name="feedback" value={feedback} />
          {hiddenMembers}
        </div>
      ) : (
        <>
          {submissionsCard}
          <div className="flex flex-wrap items-start gap-4 lg:flex-nowrap">
            <div className="min-w-0 flex-1 basis-full space-y-3 lg:basis-0">
              {absent ? (
                <>
                  <p className="bg-muted rounded-xl p-3 text-sm">
                    {ATTENDANCE_LABELS[attendance]} : les critères ne sont pas notés pour cette
                    copie.
                  </p>
                  {hiddenCriteria(null)}
                  {hiddenChecks(null)}
                  {hiddenAxisComments}
                </>
              ) : grid ? (
                <>
                  <div
                    className="flex flex-wrap items-center gap-2"
                    role="group"
                    aria-label="Grille"
                  >
                    <Button
                      type="button"
                      variant={compact ? "outline" : "default"}
                      aria-pressed={!compact}
                      onClick={() => setCompact(false)}
                    >
                      Grille : critère par critère
                    </Button>
                    <Button
                      type="button"
                      variant={compact ? "default" : "outline"}
                      aria-pressed={compact}
                      onClick={() => setCompact(true)}
                    >
                      Grille : toute la grille
                    </Button>
                  </div>
                  {compact ? (
                    <section className="bg-card rounded-xl border p-4 shadow-sm">
                      {compactView()}
                    </section>
                  ) : step ? (
                    <>
                      <div role="group" aria-label="Critères" className="flex flex-wrap gap-2">
                        {ordered.map((c) => {
                          const pill = pointsPill(c);
                          const on = c.id === step.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              aria-current={on ? "step" : undefined}
                              onClick={() => setStepId(c.id)}
                              className={`focus-visible:ring-ring flex min-h-11 max-w-full items-center gap-2 rounded-xl border-[1.5px] px-3 text-left text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none ${on ? "border-primary bg-primary/10" : "hover:bg-accent"}`}
                            >
                              {c.is_bonus ? "Bonus · " : ""}
                              {c.label}
                              <span
                                className={`rounded-full border px-2 text-xs font-bold ${pill.tone === "ok" ? "border-status-ready text-mint" : pill.tone === "wip" ? "border-status-published text-sky" : "border-status-todo text-sun"}`}
                              >
                                {pill.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {stepCard(step, stepIndex)}
                      {hiddenCriteria(step.id)}
                      {hiddenChecks(step.id)}
                      {hiddenAxisComments}
                    </>
                  ) : null}
                </>
              ) : bonusScale ? (
                <div className="bg-card space-y-2 rounded-xl border p-5 shadow-sm">
                  <Label htmlFor={`${uid}-raw`}>
                    Score de certification (0–{Math.max(...bonusScale.map((b) => b.max))})
                  </Label>
                  <Input
                    id={`${uid}-raw`}
                    name="rawScore"
                    type="number"
                    step="1"
                    min={0}
                    max={Math.max(...bonusScale.map((b) => b.max))}
                    inputMode="numeric"
                    value={rawScore}
                    onChange={(e) => setRawScore(e.target.value)}
                    aria-describedby={`${uid}-raw-note`}
                  />
                  <p id={`${uid}-raw-note`} role="status" className="text-sm">
                    {scaleResult?.status === "ok" ? (
                      <strong>Note bonus : {formatNumber(scaleResult.points)} / 20</strong>
                    ) : scaleResult?.status === "error" ? (
                      <span className="text-destructive">{scaleResult.message}</span>
                    ) : (
                      <span className="text-muted-foreground">
                        Pas de score saisi : pas de note, la moyenne n’est pas touchée.
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {bonusEffectLine ??
                      "Bonus : la note ne peut que remonter la moyenne du module, jamais la baisser."}
                  </p>
                </div>
              ) : (
                <div className="bg-card space-y-1 rounded-xl border p-5 shadow-sm">
                  <Label htmlFor={`${uid}-value`}>Note (/{maxScore})</Label>
                  <Input
                    id={`${uid}-value`}
                    name="value"
                    type="number"
                    step="0.5"
                    min={0}
                    max={maxScore}
                    value={directValue}
                    onChange={(e) => setDirectValue(e.target.value)}
                    required
                  />
                </div>
              )}
              {members ? (
                <div className="bg-card rounded-xl border p-4 shadow-sm">
                  {membersFieldset(members)}
                </div>
              ) : null}
            </div>

            <aside
              className="w-full min-w-0 space-y-3 lg:sticky lg:top-2 lg:w-80 lg:flex-none"
              aria-label="Contexte de la copie"
            >
              {totalCard}
              {attendanceFieldset}
              {observationsCard}
            </aside>
          </div>
          {/* Bilan sous la grille, en pleine largeur : de la place pour écrire. */}
          {bilanCard}
        </>
      )}

      {legacyComments.length > 0 ? (
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Phrases (ancien mode)</legend>
          <p className="text-muted-foreground text-xs">
            Déjà liés à cette note ; décoche pour les retirer. Les nouvelles phrases s’insèrent
            directement dans les commentaires.
          </p>
          <ul className="space-y-1">
            {legacyComments.map((c) => (
              <li key={c.id} className="flex items-start gap-2">
                <Checkbox
                  id={`${uid}-comment_${c.id}`}
                  name="predefinedCommentIds"
                  value={c.id}
                  defaultChecked
                  className="mt-0.5"
                />
                <Label htmlFor={`${uid}-comment_${c.id}`} className="font-normal">
                  {c.text}
                </Label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {state.conflict ? (
        <div role="alert" className="border-status-todo bg-muted space-y-2 rounded-xl border p-3">
          <p className="text-sm font-semibold">Cette copie a été modifiée dans un autre onglet.</p>
          <p className="text-sm">
            Rien n’a été écrasé. Recharge la page pour voir la dernière version, puis refais ta
            modification si besoin.
          </p>
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            Recharger la copie
          </Button>
        </div>
      ) : state.error ? (
        <ActionError error={state.error} />
      ) : null}
      {state.saved && state.elsewhere && !dirty ? (
        <p role="status" className="text-muted-foreground text-sm">
          D’autres champs ont changé dans un autre onglet ; ils sont conservés.{" "}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => window.location.reload()}
          >
            Recharger pour les voir
          </button>
        </p>
      ) : null}

      <div className="bg-background/95 sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t py-2.5 backdrop-blur">
        <p className="text-sm" aria-live="polite">
          <strong className="font-heading text-lg">
            {totalEmpty ? "—" : `${formatNumber(shownValue)} / ${formatNumber(totals.maxScore)}`}
          </strong>
          <span className="text-muted-foreground">
            {totalEmpty
              ? ` · ${totalEmpty}`
              : inProgressNote
                ? ` · total en direct, ${inProgressNote}`
                : " · total en direct"}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {state.saved && !dirty ? (
            <span className="sr-only" role="status">
              Note enregistrée. {title} est à jour.
            </span>
          ) : null}
          {/* Une seule façon d'enregistrer : automatique, état visible ci-contre. */}
          {statusPill}
        </div>
      </div>
    </form>
  );
}
