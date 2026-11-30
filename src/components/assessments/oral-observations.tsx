"use client";

import { useRef, useState } from "react";

import { saveOralObservation } from "@/app/(app)/modules/[id]/assessments/[assessmentId]/oral/observation-actions";
import { PrivateCheckbox } from "@/components/notebook/private-checkbox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-guard";

export interface OralObservationGroup {
  id: string;
  name: string;
  members: { id: string; name: string }[];
}

export interface OralObservation {
  note: string;
  isPrivate: boolean;
}

const EMPTY: OralObservation = { note: "", isPrivate: false };

/**
 * Observations de l'oral, par personne et sans note : on choisit le groupe en haut (il suit le
 * passage en cours), chaque texte s'enregistre à la sortie du champ. Le compte par groupe montre
 * les oublis.
 */
export function OralObservations({
  moduleId,
  assessmentId,
  groups,
  activeGroupId,
  initial,
}: {
  moduleId: string;
  assessmentId: string;
  groups: OralObservationGroup[];
  activeGroupId: string;
  /** Observations déjà saisies, par personne. */
  initial: Record<string, OralObservation>;
}) {
  const [drafts, setDrafts] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [shownId, setShownId] = useState(activeGroupId);
  const [lastActive, setLastActive] = useState(activeGroupId);
  // Le groupe affiché suit le passage en cours ; un clic permet de revenir sur un autre groupe.
  if (activeGroupId !== lastActive) {
    setLastActive(activeGroupId);
    setShownId(activeGroupId);
  }
  // Les enregistrements partent l'un après l'autre : la dernière saisie est toujours la dernière écrite.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const same = (a: OralObservation = EMPTY, b: OralObservation = EMPTY) =>
    a.note.trim() === b.note.trim() && a.isPrivate === b.isPrivate;
  const unsaved = Object.keys(drafts).some((id) => !same(drafts[id], saved[id]));
  useUnsavedChangesGuard(unsaved);

  function save(student: { id: string; name: string }, next: OralObservation) {
    // Sans texte, il n'y a rien à garder (ni rien à effacer si rien n'était enregistré).
    if (same(next, saved[student.id]) || (!next.note.trim() && !saved[student.id]?.note)) return;
    setStatus("Enregistrement…");
    queue.current = queue.current.then(async () => {
      try {
        const res = await saveOralObservation(moduleId, assessmentId, student.id, next);
        if (res.error) {
          setStatus("");
          setError(`${student.name} : ${res.error}`);
          return;
        }
        setError("");
        setSaved((prev) => ({ ...prev, [student.id]: next }));
        setStatus(`Enregistré : ${student.name}.`);
      } catch {
        setStatus("");
        setError(`${student.name} : pas enregistré. Ton texte est encore là, réessaie.`);
      }
    });
  }

  const countOf = (g: OralObservationGroup) =>
    g.members.filter((m) => saved[m.id]?.note.trim()).length;

  return (
    <section
      aria-labelledby="oral-observations"
      className="bg-card space-y-2 rounded-xl border px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="oral-observations" className="text-sm font-semibold">
          Observations par personne
        </h2>
        <p role="status" aria-live="polite" className="text-muted-foreground min-h-5 text-sm">
          {status}
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div role="group" aria-label="Groupe affiché" className="flex flex-wrap gap-2">
        {groups.map((g) => (
          <Button
            key={g.id}
            type="button"
            size="touch"
            variant={g.id === shownId ? "secondary" : "outline"}
            aria-pressed={g.id === shownId}
            onClick={() => setShownId(g.id)}
            className="h-auto flex-col items-start gap-0 py-1"
          >
            <span>{g.name}</span>
            <span className="text-xs font-normal">
              {countOf(g)}/{g.members.length} personne{g.members.length > 1 ? "s" : ""} avec une
              observation
            </span>
          </Button>
        ))}
      </div>
      {groups.map((g) => (
        // Les autres groupes restent montés, masqués : aucune saisie n'est perdue.
        <ul key={g.id} hidden={g.id !== shownId} className="grid gap-3 md:grid-cols-2">
          {g.members.map((m) => {
            const draft = drafts[m.id] ?? EMPTY;
            const fieldId = `oral-obs-${m.id}`;
            return (
              <li key={m.id} className="space-y-1">
                <Label htmlFor={fieldId}>{m.name}</Label>
                <Textarea
                  id={fieldId}
                  rows={2}
                  maxLength={1000}
                  value={draft.note}
                  className="field-sizing-content min-h-16 resize-y"
                  onChange={(e) => {
                    const note = e.target.value;
                    setDrafts((prev) => ({ ...prev, [m.id]: { ...draft, note } }));
                  }}
                  onBlur={(e) => save(m, { ...draft, note: e.currentTarget.value })}
                />
                <PrivateCheckbox
                  checked={draft.isPrivate}
                  aria-describedby={`${fieldId}-who`}
                  onChange={(e) => {
                    const next = { ...draft, isPrivate: e.target.checked };
                    setDrafts((prev) => ({ ...prev, [m.id]: next }));
                    save(m, next);
                  }}
                />
                <span id={`${fieldId}-who`} className="sr-only">
                  Observation sur {m.name}
                </span>
              </li>
            );
          })}
        </ul>
      ))}
    </section>
  );
}
