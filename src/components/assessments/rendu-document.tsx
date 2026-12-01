"use client";

import { useState } from "react";
import { ExternalLink, Plus } from "lucide-react";

import { DocumentPreview, openHref } from "@/components/assessments/document-preview";
import { SubmissionItems } from "@/components/assessments/submission-items";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { lateLabel, lateMinutes, parisDayTime } from "@/lib/deposits/rules";
import { itemTitle, type SubmissionItemLike } from "@/lib/projects/submission-items";
import { cn } from "@/lib/utils";

export interface DocumentCopy {
  id: string;
  name: string;
  isGroup: boolean;
  items: SubmissionItemLike[];
  history?: { key: string; at: string | null; by: string | null; items: SubmissionItemLike[] }[];
}

/**
 * Rendu d'une copie, au centre de l'écran de correction (notée ou point d'étape) : un onglet par
 * élément déposé, le document sur toute la hauteur, et l'ajout derrière « Ajouter ».
 */
export function RenduDocument({
  moduleId,
  assessmentId,
  copy,
  deadline,
  startedAt,
}: {
  moduleId: string;
  assessmentId: string;
  copy: DocumentCopy;
  /** Date limite (ISO) : le retard est affiché, sans effet sur la note. */
  deadline: string | null;
  /** Début de la correction en cours (`null` si terminée) : signale un dépôt arrivé depuis. */
  startedAt: string | null;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // D'abord un fichier ; un lien seulement s'il n'y a que des liens.
  const item =
    copy.items.find((i) => i.id === chosen) ??
    copy.items.find((i) => i.kind !== "link") ??
    copy.items[0];
  const deposit = copy.items
    .filter((i) => i.added_by === "student" && i.submitted_at)
    .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""))[0];
  const isDeposit = item?.added_by === "student" && !!item.submitted_at;
  const late =
    isDeposit && deadline
      ? lateMinutes(new Date(deadline), new Date(item.submitted_at as string))
      : 0;
  const href = item ? openHref(assessmentId, item) : "";

  return (
    <section
      aria-labelledby="rendu-title"
      className="bg-card flex min-h-120 flex-col rounded-xl border xl:h-full xl:min-h-0"
    >
      <h2 id="rendu-title" className="sr-only">
        Rendu de {copy.name}
      </h2>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2 pb-1">
        <div role="group" aria-label="Éléments du rendu" className="flex min-w-0 flex-wrap gap-1.5">
          {copy.items.map((i) => (
            <button
              key={i.id}
              type="button"
              aria-pressed={!adding && i.id === item?.id}
              data-action="co-item"
              title={itemTitle(i)}
              onClick={() => {
                setChosen(i.id);
                setAdding(false);
              }}
              className={cn(
                "relative h-7.5 max-w-60 cursor-pointer truncate rounded-lg border px-3 text-[0.8125rem] font-medium",
                !adding && i.id === item?.id
                  ? "border-btn-border bg-sidebar-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground border-transparent",
              )}
            >
              {itemTitle(i)}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {item ? (
            <span className="text-muted-foreground text-[0.8125rem]">
              {isDeposit
                ? `déposé le ${parisDayTime(item.submitted_at as string)}${item.submitted_by_name ? ` par ${item.submitted_by_name}` : ""}`
                : `ajouté par toi le ${parisDayTime(item.created_at)}`}
              {late > 0 ? ` · en retard de ${lateLabel(late)} (sans effet)` : ""}
            </span>
          ) : null}
          {href ? (
            <Button asChild size="sm" variant="ghost" data-action="co-open">
              <a href={href} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden />
                Ouvrir à part<span className="sr-only"> (nouvel onglet)</span>
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-expanded={adding}
            data-action="co-file"
            onClick={() => setAdding((a) => !a)}
          >
            <Plus aria-hidden />
            {adding ? "Fermer l’ajout" : "Ajouter"}
          </Button>
        </div>
      </div>
      {startedAt && deposit?.submitted_at && deposit.submitted_at > startedAt ? (
        <Notice
          level="warning"
          title={`Nouveau dépôt le ${parisDayTime(deposit.submitted_at)}, depuis le début de ta correction.`}
          className="mx-3"
        >
          Ce qui est déjà écrit reste en place. Une version remplacée se retrouve dans « Ajouter ».
        </Notice>
      ) : null}
      {adding ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <SubmissionItems
            moduleId={moduleId}
            assessmentId={assessmentId}
            deadline={deadline}
            rows={[
              {
                owner: { kind: copy.isGroup ? "group" : "student", id: copy.id },
                name: copy.name,
                items: copy.items,
                history: copy.history,
              },
            ]}
          />
        </div>
      ) : (
        <div className="bg-inset-card m-3 mt-1 flex min-h-96 flex-1 flex-col overflow-auto rounded-lg xl:min-h-0">
          {item ? (
            <DocumentPreview key={item.id} assessmentId={assessmentId} item={item} />
          ) : (
            <p className="text-muted-foreground m-auto p-6 text-center text-sm">
              Pas de rendu. « Ajouter » permet de déposer un fichier ou un lien reçu autrement.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
