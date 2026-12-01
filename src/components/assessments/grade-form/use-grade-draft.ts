import { useActionState, useEffect, useRef, useState } from "react";

import type { GradeFormState } from "@/app/(app)/modules/[id]/assessments/grade-actions";
import type { MemberDraft } from "@/components/assessments/grade-form/attendance";
import { isAttendance, type Attendance, type MemberOverride } from "@/lib/assessments/attendance";
import { parseCriterionComments } from "@/lib/assessments/feedback";
import type { GradeContent } from "@/lib/assessments/merge";
import type { GridWithCriteria } from "@/lib/assessments/queries";
import { scaleToPoints, type ScaleBand } from "@/lib/assessments/score-scale";
import { computeTotals, describeOverflow, gradingProgress } from "@/lib/assessments/scoring";
import {
  AUTOSAVE_DELAY_MS,
  formSnapshot,
  shouldAutosave,
  type CopyStatus,
} from "@/lib/assessments/session";
import { frTime } from "@/lib/fr-time";
import { useOnline } from "@/lib/use-online";
import type { Tables } from "@/types/db";

export type GradeAction = (state: GradeFormState, formData: FormData) => Promise<GradeFormState>;

/** Ce que la session de correction peut demander à une copie. */
export interface CopyControls {
  isDirty: () => boolean;
  save: () => void;
}

/**
 * Saisie d'une copie : valeurs, total en direct, enregistrement automatique, reprise de ce qui a
 * changé dans un autre onglet, mode hors ligne. L'affichage est dans `grade-form.tsx`.
 */
export function useGradeDraft({
  id,
  action,
  grid,
  maxScore,
  grade,
  autoValidatedIds,
  members,
  memberOverrides,
  bonusScale,
  onStatus,
  register,
}: {
  id: string;
  action: GradeAction;
  grid: GridWithCriteria | null;
  maxScore: number;
  grade?: Tables<"grade">;
  autoValidatedIds: string[];
  members?: { id: string; name: string }[];
  memberOverrides?: Record<string, MemberOverride>;
  bonusScale: ScaleBand[] | null;
  onStatus?: (id: string, status: CopyStatus) => void;
  register?: (id: string, controls: CopyControls | null) => void;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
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
  const [savedAt, setSavedAt] = useState<string | null>(null);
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

  function changeAttendance(value: Attendance) {
    setAttendance(value);
    setAttendanceTouched(true);
  }

  /** À chaque envoi : retient exactement ce qui part. Hors connexion, rien ne part. */
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (!navigator.onLine) {
      e.preventDefault();
      return;
    }
    setSubmitted(snapshot);
    setSentAttendance(attendance);
  }

  return {
    state,
    formAction,
    pending,
    formRef,
    base,
    inputs,
    setInputs,
    directValue,
    setDirectValue,
    rawScore,
    setRawScore,
    scaleResult,
    criterionComments,
    setCriterionComments,
    strengths,
    setStrengths,
    progress,
    setProgress,
    feedback,
    setFeedback,
    attendance,
    attendanceTouched,
    changeAttendance,
    attendanceBase,
    memberBase,
    memberState,
    setMemberState,
    isGroup,
    absent,
    criteria,
    totals,
    gp,
    scaled,
    overflow,
    savedAt,
    dirty,
    online,
    ready,
    onSubmit,
  };
}
