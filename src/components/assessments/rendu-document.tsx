import { ExternalLink } from "lucide-react";

import { SubmissionItems } from "@/components/assessments/submission-items";
import type { RenduCopy } from "@/components/assessments/rendu-review";
import { Notice } from "@/components/ui/notice";
import { lateLabel, lateMinutes, parisDayTime } from "@/lib/deposits/rules";
import { itemTitle, type SubmissionItemLike } from "@/lib/projects/submission-items";

const isPdf = (i: SubmissionItemLike) => /\.pdf$/i.test(i.file_name ?? "");
const isImage = (i: SubmissionItemLike) => /\.(png|jpe?g|gif|webp)$/i.test(i.file_name ?? "");

/** Rendu d'une copie : le document comme une feuille, puis tous ses éléments et ses versions. */
export function RenduDocument({
  moduleId,
  assessmentId,
  copy,
  deadline,
}: {
  moduleId: string;
  assessmentId: string;
  copy: RenduCopy;
  /** Date limite (ISO) : le retard est affiché, sans effet sur la note. */
  deadline: string | null;
}) {
  const deposit = copy.items
    .filter((i) => i.added_by === "student" && i.submitted_at)
    .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""))[0];
  const late =
    deposit?.submitted_at && deadline
      ? lateMinutes(new Date(deadline), new Date(deposit.submitted_at))
      : 0;
  const preview = copy.items.find((i) => i.kind !== "link" && (isPdf(i) || isImage(i)));
  const href = preview
    ? `/api/assessments/${assessmentId}/submissions/${preview.id}?apercu=1`
    : null;
  const isNew =
    !!deposit?.submitted_at &&
    !!copy.init.startedAt &&
    !copy.init.hasNote &&
    deposit.submitted_at > copy.init.startedAt;

  return (
    <section
      aria-labelledby="rendu-title"
      className="bg-card flex min-h-0 flex-col rounded-xl border lg:overflow-y-auto"
    >
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3 pb-1">
        <h2 id="rendu-title" className="text-sm font-semibold">
          Rendu{" "}
          <span className="text-muted-foreground-2 text-[0.8125rem] font-normal">
            {preview ? itemTitle(preview) : ""}
            {deposit?.submitted_at ? ` · déposé le ${parisDayTime(deposit.submitted_at)}` : ""}
            {deposit?.submitted_by_name ? ` par ${deposit.submitted_by_name}` : ""}
            {late > 0 ? ` · en retard de ${lateLabel(late)}` : ""}
          </span>
        </h2>
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            data-action="co-open"
            className="text-muted-foreground hover:text-foreground ml-auto inline-flex min-h-11 items-center gap-1 text-[0.8125rem] font-medium"
          >
            <ExternalLink aria-hidden className="size-3.5" />
            Ouvrir à part<span className="sr-only"> (nouvel onglet)</span>
          </a>
        ) : null}
      </div>
      {isNew && deposit?.submitted_at ? (
        <Notice
          level="warning"
          title={`Nouveau dépôt le ${parisDayTime(deposit.submitted_at)}, pendant ta correction.`}
          className="mx-3"
        >
          Ce qui est déjà noté reste en place. L’ancien dépôt est dans « Anciennes versions ».
        </Notice>
      ) : null}
      {href && preview ? (
        <div className="m-3 flex min-h-96 flex-1 overflow-hidden rounded-lg bg-[#f3f3f5]">
          {isPdf(preview) ? (
            <iframe
              title={`Aperçu : ${itemTitle(preview)}`}
              src={href}
              className="min-h-96 w-full flex-1"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- fichier privé servi par l'API, taille inconnue
            <img
              src={href}
              alt={`Rendu : ${itemTitle(preview)}`}
              loading="lazy"
              decoding="async"
              className="m-auto max-w-full"
            />
          )}
        </div>
      ) : null}
      <details open={!preview} className="px-4 pb-3" data-action="co-file">
        <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-medium">
          {copy.items.length === 0
            ? "Pas de rendu : ajouter un fichier ou un lien"
            : `Tous les éléments (${copy.items.length}), ajouter un fichier ou un lien`}
        </summary>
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
      </details>
    </section>
  );
}
