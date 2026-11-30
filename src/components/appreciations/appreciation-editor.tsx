"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Check, Copy, Lock, MessageSquare, X } from "lucide-react";

import {
  proposeDraft,
  saveAppreciation,
  savePrivateNotes,
  setReported,
  setReviewStatus,
} from "@/app/(app)/modules/[id]/appreciations/actions";
import { Pill } from "@/components/dashboard/pill";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/components/use-confirm";
import {
  appreciationStatus,
  counterLabel,
  hasHole,
  textOnly,
} from "@/lib/appreciations/appreciation";
import { genderedWords, mentionsClient, sharedSentences } from "@/lib/appreciations/checks";
import { REVIEW_LABELS, type ReviewStatus } from "@/lib/appreciations/review";
import { frTime } from "@/lib/fr-time";
import { RETRY } from "@/lib/messages";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-guard";

export interface AppreciationEditorHandle {
  /** Enregistre ce qui est en attente ; `false` en cas d'échec. */
  flush: () => Promise<boolean>;
}

const AUTOSAVE_MS = 1200;
const STATUS_TONE = { to_review: "warn", validated: "ok", rejected: "lock" } as const;

/**
 * Appréciation d'une personne : souvenirs en vrac, brouillon modifiable et relecture (valider,
 * invalider, commenter). Tout s'enregistre seul ; rien n'est publié d'ici.
 */
export function AppreciationEditor({
  moduleId,
  studentId,
  firstName,
  lastName,
  initial,
  initialStatus,
  initialModifiedAt,
  initialMemories,
  initialComment,
  otherTexts,
  isSimulation,
  max,
  backHref,
  nextHref,
  ref,
}: {
  moduleId: string;
  studentId: string;
  firstName: string;
  lastName: string;
  initial: string;
  initialStatus: ReviewStatus;
  /** Texte modifié après sa validation (date ISO). */
  initialModifiedAt: string | null;
  initialMemories: string;
  initialComment: string;
  /** Appréciations des autres personnes du module (phrases transposables). */
  otherTexts: string[];
  /** Le client du module était simulé. */
  isSimulation: boolean;
  max: number;
  backHref: string;
  nextHref: string | null;
  /** Donne à la barre du haut de quoi enregistrer avant de changer de personne. */
  ref: React.Ref<AppreciationEditorHandle>;
}) {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const name = `${firstName} ${lastName}`;
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [memories, setMemories] = useState(initialMemories);
  const [comment, setComment] = useState(initialComment);
  const [savedNotes, setSavedNotes] = useState({
    memories: initialMemories,
    comment: initialComment,
  });
  const [review, setReview] = useState(initialStatus);
  const [modifiedAt, setModifiedAt] = useState(initialModifiedAt);
  const [commentOpen, setCommentOpen] = useState(initialComment !== "");
  const [variant, setVariant] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Dernière saisie et envois à la suite : une réponse lente n'écrase jamais un texte plus récent.
  const latest = useRef({ text: initial, memories: initialMemories, comment: initialComment });
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  const status = appreciationStatus(text, max);
  const textPending = text.trim() !== saved.trim();
  const notesPending =
    memories.trim() !== savedNotes.memories.trim() || comment.trim() !== savedNotes.comment.trim();
  useUnsavedChangesGuard(textPending || notesPending);
  const savedRef = useRef({ text: initial, memories: initialMemories, comment: initialComment });

  // Contrôles sur le texte, un peu après la frappe (jamais bloquants).
  const checked = useDeferredValue(text);
  const warnings = useMemo(() => {
    const out = genderedWords(checked).map(
      (w) => `« ${w} » : ce mot s’accorde, préfère une tournure neutre.`,
    );
    for (const s of sharedSentences(checked, otherTexts))
      out.push(
        `« ${s.sentence} » : cette phrase est aussi chez ${s.count} personne${s.count > 1 ? "s" : ""}.`,
      );
    if (isSimulation && mentionsClient(checked))
      out.push("C’était une simulation : nuance « client » ?");
    return out;
  }, [checked, otherTexts, isSimulation]);

  /** Enregistre tout ce qui est en attente ; `false` si quelque chose n'a pas pu l'être. */
  function flush(): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    const run = async () => {
      const now = { ...latest.current };
      try {
        if (now.text.trim() !== savedRef.current.text.trim()) {
          const res = await saveAppreciation(moduleId, studentId, now.text);
          if (res.error) {
            setError(res.error);
            return false;
          }
          savedRef.current.text = now.text;
          setSaved(now.text);
          setModifiedAt(res.modifiedAt ?? null);
          if (!now.text.trim()) setReview("to_review");
          setMessage(`Enregistré à ${res.savedAt}.`);
        }
        if (
          now.memories.trim() !== savedRef.current.memories.trim() ||
          now.comment.trim() !== savedRef.current.comment.trim()
        ) {
          const res = await savePrivateNotes(moduleId, studentId, now);
          if (res.error) {
            setError(res.error);
            return false;
          }
          savedRef.current.memories = now.memories;
          savedRef.current.comment = now.comment;
          setSavedNotes({ memories: now.memories, comment: now.comment });
          setMessage(`Enregistré à ${res.savedAt}.`);
        }
        setError("");
        return true;
      } catch {
        setError("L’enregistrement a échoué : ton texte est encore là, réessaie.");
        return false;
      }
    };
    queue.current = queue.current.then(run);
    return queue.current;
  }
  useImperativeHandle(ref, () => ({ flush }));

  function change(patch: Partial<typeof latest.current>) {
    latest.current = { ...latest.current, ...patch };
    if (patch.text !== undefined) setText(patch.text);
    if (patch.memories !== undefined) setMemories(patch.memories);
    if (patch.comment !== undefined) setComment(patch.comment);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch {
      setError(`L’action n’a pas abouti. ${RETRY}`);
    } finally {
      setBusy(false);
    }
  }

  const propose = () =>
    run(async () => {
      if (
        text.trim() &&
        !(await confirm({
          title: "Remplacer ton texte par un brouillon ?",
          description: "Ce que tu as écrit dans cette appréciation est remplacé.",
          confirmLabel: "Remplacer",
        }))
      )
        return;
      const r = await proposeDraft(moduleId, studentId, latest.current.memories, variant);
      setVariant((v) => v + 1);
      change({ text: r.text });
      if (await flush()) setMessage(`Brouillon proposé pour ${name} : relis-le, puis valide.`);
    });

  const decide = (next: "validated" | "rejected") =>
    run(async () => {
      if (!(await flush())) return;
      const r = await setReviewStatus(moduleId, studentId, next);
      if (r.error) {
        setError(r.error);
        return;
      }
      setReview(next);
      setModifiedAt(null);
      setMessage(
        next === "validated"
          ? `Appréciation de ${name} validée.`
          : `Appréciation de ${name} invalidée : à réécrire.`,
      );
      if (next === "validated" && nextHref) router.prefetch(nextHref);
      router.refresh();
    });

  const copy = () =>
    run(async () => {
      if (!(await flush())) return;
      try {
        await navigator.clipboard.writeText(textOnly(latest.current.text));
      } catch {
        setMessage("Copie impossible depuis ce navigateur : sélectionne le texte à la main.");
        return;
      }
      const r = await setReported(moduleId, studentId, true);
      if (r.error) setError(r.error);
      else setMessage(`Appréciation de ${name} copiée (texte seul), marquée reportée.`);
    });

  return (
    <section
      aria-labelledby="ed"
      className="bg-card flex min-h-0 flex-col gap-2 rounded-xl border px-4 py-3 lg:overflow-y-auto"
    >
      {confirmDialog}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ed" className="text-sm font-semibold">
          Son appréciation
        </h2>
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <Pill tone={STATUS_TONE[review]}>{REVIEW_LABELS[review]}</Pill>
          {review === "validated" && modifiedAt ? (
            <span className="text-muted-foreground">
              modifiée après validation, à {frTime(modifiedAt)}
            </span>
          ) : null}
        </span>
      </div>

      <div className="space-y-1">
        <Label htmlFor="memories" className="flex items-center gap-1.5">
          <Lock aria-hidden className="size-3.5" />
          Tes souvenirs en vrac (privé)
        </Label>
        <Textarea
          id="memories"
          rows={4}
          maxLength={4000}
          value={memories}
          aria-describedby="memories-hint"
          className="field-sizing-content min-h-22"
          onChange={(e) => change({ memories: e.target.value })}
          onBlur={() => void flush()}
        />
        <p id="memories-hint" className="text-muted-foreground text-xs">
          Un fait précis, une scène, un progrès. La première phrase est reprise dans le brouillon.
        </p>
      </div>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="appreciation-text">Brouillon de l’appréciation</Label>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void propose()}
          >
            {variant > 0 ? "Une autre proposition" : "Proposer un brouillon"}
          </Button>
        </div>
        <Textarea
          id="appreciation-text"
          value={text}
          rows={6}
          aria-describedby="appreciation-count appreciation-checks"
          aria-invalid={status === "too_long" ? true : undefined}
          className="field-sizing-content min-h-32"
          onChange={(e) => change({ text: e.target.value })}
          onBlur={() => void flush()}
        />
        <div className="flex flex-wrap justify-between gap-2 text-xs">
          <p
            id="appreciation-count"
            className={status === "too_long" ? "text-destructive" : "text-muted-foreground"}
          >
            {counterLabel(text, max)}
            {status === "too_long" ? " : raccourcis avant de valider ou de copier." : ""}
            {hasHole(text) ? " · il reste un [à compléter…]" : ""}
          </p>
          <p role="status" className="text-muted-foreground">
            {textPending || notesPending ? "Enregistrement…" : message}
          </p>
        </div>
        <ul id="appreciation-checks" aria-live="polite" className="text-sun space-y-0.5 text-sm">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="touch"
          disabled={busy || status !== "written"}
          onClick={() => void decide("validated")}
        >
          <Check aria-hidden />
          Valider
        </Button>
        <Button
          type="button"
          size="touch"
          variant="secondary"
          disabled={busy || text.trim() === ""}
          onClick={() => void decide("rejected")}
        >
          <X aria-hidden />
          Invalider
        </Button>
        <Button
          type="button"
          size="touch"
          variant="ghost"
          aria-expanded={commentOpen}
          aria-controls="private-comment-block"
          onClick={() => setCommentOpen((o) => !o)}
        >
          <MessageSquare aria-hidden />
          Commenter
        </Button>
        <Button
          type="button"
          size="touch"
          variant="ghost"
          disabled={busy || status !== "written"}
          onClick={() => void copy()}
        >
          <Copy aria-hidden />
          Copier pour Hyperplanning
        </Button>
      </div>

      <div id="private-comment-block" hidden={!commentOpen} className="space-y-1">
        <Label htmlFor="private-comment" className="flex items-center gap-1.5">
          <Lock aria-hidden className="size-3.5" />
          Commentaire pour toi (jamais publié)
        </Label>
        <Textarea
          id="private-comment"
          rows={4}
          maxLength={2000}
          value={comment}
          className="field-sizing-content min-h-22"
          onChange={(e) => change({ comment: e.target.value })}
          onBlur={() => void flush()}
        />
      </div>
      <Link
        href={`${backHref}#student-${studentId}`}
        className="text-muted-foreground text-sm underline underline-offset-2"
        onClick={async (e) => {
          e.preventDefault();
          if (await flush()) router.push(`${backHref}#student-${studentId}`);
        }}
      >
        ← Toutes les appréciations
      </Link>
    </section>
  );
}
