"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { saveOralField } from "@/app/(app)/modules/[id]/assessments/[assessmentId]/oral/space-actions";
import { OralSpace, type OralSpaceInit } from "@/components/assessments/oral-space";
import { CopyHeader, CopyRail, ViewSwitch, type NavCopy } from "@/components/assessments/copy-nav";
import { RenduDocument } from "@/components/assessments/rendu-document";
import { LetterChoice } from "@/components/assessments/letter-choice";
import { Button } from "@/components/ui/button";
import type { OralCriterion } from "@/lib/assessments/oral-space";
import { cn } from "@/lib/utils";
import type { SubmissionItemLike } from "@/lib/projects/submission-items";

export interface RenduCopy {
  id: string;
  name: string;
  isGroup: boolean;
  members: { id: string; name: string }[];
  init: OralSpaceInit;
  items: SubmissionItemLike[];
  /** Versions remplacées (plus récente d'abord). */
  history?: { key: string; at: string | null; by: string | null; items: SubmissionItemLike[] }[];
}

/**
 * Corriger un rendu (fichiers ou liens) en trois zones à hauteur d'écran : les copies, le rendu, la
 * grille en lettres. Même espace de correction que l'oral (lettres, notes privées, écriture tout ou
 * rien, mode lecture d'une note écrite).
 */
export function RenduReview({
  moduleId,
  assessmentId,
  copies,
  criteria,
  autoValidatedIds,
  maxScore,
  schoolRule,
  deadline,
  initialId,
  initialView,
  withRendu = true,
}: {
  moduleId: string;
  assessmentId: string;
  copies: RenduCopy[];
  criteria: OralCriterion[];
  autoValidatedIds: string[];
  maxScore: number | null;
  schoolRule: "keep_group_grade" | "makeup";
  /** Date limite du dépôt (ISO) : le retard est affiché, sans effet sur la note. */
  deadline: string | null;
  initialId?: string;
  /** « Par critère » à l’ouverture (`?vue=critere`, ancienne page « Comparer un critère »). */
  initialView?: "copy" | "criterion";
  /** Oral : aucun rendu, la grille en lettres prend toute la largeur (pas de bloc « Rendu »). */
  withRendu?: boolean;
}) {
  const start = Math.max(
    0,
    copies.findIndex((c) => c.id === initialId),
  );
  const [index, setIndex] = useState(start);
  const [view, setView] = useState<"copy" | "criterion">(initialView ?? "copy");
  const [criterionId, setCriterionId] = useState(criteria.find((c) => !c.isBonus)?.id ?? "");
  // Lettres posées depuis « Par critère » (copie → critère → lettre / version), par-dessus le chargement.
  const [edits, setEdits] = useState<Record<string, { letter: string; version: number }>>({});
  const router = useRouter();
  const [gapsOpen, setGapsOpen] = useState(false);
  // Copies au brouillon ouvert (« Modifier » sur une note écrite, gardé dans ce navigateur).
  const [drafts, setDrafts] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (view !== "criterion") return;
    const open = new Set<string>();
    for (const c of copies) {
      try {
        if (window.localStorage.getItem(`oral-draft:${assessmentId}:${c.id}`) === "1")
          open.add(c.id);
      } catch {
        // stockage indisponible : la copie reste en lecture ici
      }
    }
    queueMicrotask(() => setDrafts(open));
  }, [view, copies, assessmentId]);
  const [critMessage, setCritMessage] = useState("");
  const letterOf = (c: RenduCopy, critId: string) =>
    edits[`${c.id}|${critId}`]?.letter ?? c.init.letters[critId] ?? "";
  async function setLetterFromView(c: RenduCopy, critId: string, letter: string) {
    const key = `${c.id}|${critId}`;
    const field = `letter:${critId}`;
    const base = edits[key]?.version ?? c.init.versions[field] ?? 0;
    const next = letterOf(c, critId) === letter ? "" : letter;
    const res = await saveOralField(moduleId, assessmentId, c.id, field, next, base);
    if (!res.ok) {
      setCritMessage(
        "conflict" in res && res.conflict
          ? `La lettre de ${c.name} a changé ailleurs : ouvre la copie pour choisir.`
          : "error" in res
            ? res.error
            : "Enregistrement impossible.",
      );
      return;
    }
    setEdits((e) => ({ ...e, [key]: { letter: next, version: res.version } }));
    setCritMessage(`Lettre de ${c.name} enregistrée.`);
    // Relit les espaces : la copie affichera la lettre posée ici.
    router.refresh();
  }
  const copy = copies[index];
  // Chaque copie a sa propre adresse (?copy=…) : un onglet par copie pour comparer.
  useEffect(() => {
    if (!copy) return;
    const url = new URL(window.location.href);
    url.searchParams.set("copy", copy.id);
    window.history.replaceState(null, "", url);
  }, [copy]);
  if (!copy) return <p>Aucune copie à corriger : coche des groupes dans l’évaluation.</p>;
  const nav: NavCopy[] = copies.map((c) => ({
    id: c.id,
    name: c.name,
    done: c.init.hasNote,
    detail: c.init.hasNote ? "corrigée" : "à corriger",
  }));
  const select = (id: string) => {
    setView("copy");
    setIndex(
      Math.max(
        0,
        copies.findIndex((c) => c.id === id),
      ),
    );
  };

  return (
    <div className="flex flex-col gap-3 xl:h-[calc(100dvh-10.5rem)] xl:min-h-120">
      <CopyHeader title={copy.name} copies={nav} currentId={copy.id} onSelect={select}>
        <ViewSwitch
          views={[
            ["copy", "Par copie"],
            ["criterion", "Par critère"],
          ]}
          value={view}
          onChange={setView}
        />
      </CopyHeader>

      {view === "criterion" ? (
        <section
          aria-labelledby="by-crit"
          className="bg-card min-h-0 space-y-3 rounded-xl border p-4 lg:overflow-y-auto"
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="by-crit" className="text-sm font-semibold">
              Par critère
            </h2>
            <label className="flex items-center gap-2 text-sm">
              Critère
              <select
                value={criterionId}
                onChange={(e) => setCriterionId(e.target.value)}
                className="border-input bg-background min-h-9 rounded-md border px-2"
              >
                {criteria
                  .filter((c) => !c.isBonus)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              data-action="co-gaps"
              aria-expanded={gapsOpen}
              onClick={() => setGapsOpen((o) => !o)}
            >
              Vérifier mes écarts
            </Button>
            <p role="status" className="text-sm">
              {critMessage}
            </p>
          </div>
          {gapsOpen ? (
            <div className="bg-muted/40 rounded-lg border p-3 text-sm">
              {(["A", "B", "C", "D"] as const).map((l) => {
                const who = copies.filter((c) => letterOf(c, criterionId) === l);
                return (
                  <p key={l}>
                    <strong>{l}</strong> : {who.length ? who.map((c) => c.name).join(", ") : "—"}
                  </p>
                );
              })}
              <p>
                <strong>Sans lettre</strong> :{" "}
                {copies
                  .filter((c) => !letterOf(c, criterionId))
                  .map((c) => c.name)
                  .join(", ") || "—"}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                Relis côte à côte les copies d’une même lettre : même travail, même lettre.
              </p>
            </div>
          ) : null}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th scope="col" className="p-2 font-medium">
                  Copie
                </th>
                <th scope="col" className="p-2 font-medium">
                  Lettre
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
              {[...copies]
                .sort((a, b) => a.name.localeCompare(b.name, "fr"))
                .map((c) => (
                  <tr key={c.id} className="border-b align-top">
                    <th scope="row" className="p-2 text-left font-medium">
                      {c.name}
                    </th>
                    <td className="p-2">
                      {c.init.hasNote && !drafts.has(c.id) ? (
                        <span title="Note écrite : ouvre la copie et clique sur « Modifier »">
                          <strong>{letterOf(c, criterionId) || "—"}</strong>
                          <span className="text-muted-foreground text-xs">
                            {" "}
                            · note écrite : « Modifier » dans la copie
                          </span>
                        </span>
                      ) : (
                        <span
                          role="group"
                          aria-label={`Lettre de ${c.name}`}
                          className="flex gap-1"
                        >
                          {(["A", "B", "C", "D"] as const).map((l) => (
                            <LetterChoice
                              key={l}
                              letter={l}
                              chosen={letterOf(c, criterionId) === l}
                              proposed={false}
                              onClick={() => void setLetterFromView(c, criterionId, l)}
                            />
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="p-2 whitespace-pre-wrap">
                      {c.init.texts[`crit:${criterionId}`]?.text || "—"}
                    </td>
                    <td className="p-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setIndex(copies.findIndex((x) => x.id === c.id));
                          setView("copy");
                        }}
                      >
                        {withRendu ? "Voir le rendu" : "Voir la copie"}
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <div
        hidden={view !== "copy"}
        className={cn(
          "min-h-0 flex-1 gap-4 max-xl:space-y-3 xl:grid-rows-[minmax(0,1fr)]",
          view === "copy" && "xl:grid",
          withRendu
            ? "xl:grid-cols-[15rem_minmax(0,1fr)_27.5rem]"
            : "xl:grid-cols-[15rem_minmax(0,1fr)]",
        )}
      >
        <CopyRail copies={nav} currentId={copy.id} onSelect={select} />
        {withRendu ? (
          <RenduDocument
            key={copy.id}
            moduleId={moduleId}
            assessmentId={assessmentId}
            copy={copy}
            deadline={deadline}
            startedAt={copy.init.hasNote ? null : (copy.init.startedAt ?? null)}
          />
        ) : null}
        <OralSpace
          // Une lettre posée depuis « Par critère » : la page relue change les versions, l'espace
          // est remonté avec l'état du serveur.
          key={`${copy.id}:${Object.values(copy.init.versions).reduce((a, b) => a + b, 0)}`}
          moduleId={moduleId}
          assessmentId={assessmentId}
          subjectId={copy.id}
          subjectName={copy.name}
          isGroup={copy.isGroup}
          members={copy.members}
          criteria={criteria}
          autoValidatedIds={autoValidatedIds}
          maxScore={maxScore}
          schoolRule={schoolRule}
          init={copy.init}
          variant="rendu"
        />
      </div>
    </div>
  );
}
