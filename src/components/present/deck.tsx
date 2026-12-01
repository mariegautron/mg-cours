import { frDate } from "@/lib/fr-time";
import { ExternalLink, FileText } from "lucide-react";

import { Markdown } from "@/components/markdown";
import type { PresentSlide } from "@/components/present/present-shell";
import type { CadreBlock } from "@/lib/assessments/cadre";
import type { SubjectSection } from "@/lib/assessments/subject";
import { parseMarkdown } from "@/lib/pdf/markdown";
import { buildSlides, ROLE_LABELS, slideTitle, type SlideRole } from "@/lib/present/slides";
import {
  isImageMime,
  parseResourceFiles,
  resolveImageSrc,
  resourceFileUrl,
} from "@/lib/resources/files";
import { KIND_LABELS } from "@/lib/resources/kind";
import type { Tables } from "@/types/db";

/**
 * Fabriques de diapositives (rendu serveur) pour `PresentShell`. Chaque diapo porte l'index de sa
 * section (sommaire). N'y passer QUE des ressources filtrées par `studentFacing()`.
 */

export const formatLongDate = (iso: string) =>
  frDate(`${iso}T00:00:00`, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function coverSlide(
  section: number,
  { eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string | null },
): PresentSlide {
  return {
    section,
    label: title,
    node: (
      <div className="space-y-6 py-8">
        {eyebrow ? (
          <p className="text-primary text-2xl font-medium tracking-wide uppercase">{eyebrow}</p>
        ) : null}
        <h2 className="font-heading text-6xl leading-tight font-semibold text-balance">{title}</h2>
        {subtitle ? <p className="text-muted-foreground text-3xl">{subtitle}</p> : null}
      </div>
    ),
  };
}

export function listSlide(section: number, heading: string, items: string[]): PresentSlide {
  return {
    section,
    label: heading,
    node: (
      <div className="space-y-8">
        <h2 className="font-heading text-5xl font-semibold">{heading}</h2>
        <ul className="list-disc space-y-4 pl-10 text-3xl leading-snug">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </div>
    ),
  };
}

/** Mise en page propre à chaque rôle de diapo (titre « Exemple : … », « À toi : … »…). */
const ROLE_FRAME: Record<SlideRole, string> = {
  definition: "border-primary bg-primary/10 rounded-xl border-4 p-8",
  exemple: "border-primary/60 border-l-8 pl-8",
  exercice: "border-primary bg-primary/15 rounded-xl border-2 border-dashed p-8",
  attention: "rounded-xl border-4 border-status-todo bg-muted p-8",
  schema: "",
};

const RECAP_TITLE = /^(points? cl[ée]s?|[àa] retenir|r[ée]sum[ée]|en bref|bilan)\s*$/i;

export function markdownSlides(
  section: number,
  source: string,
  resolveSrc?: (src: string) => string,
  /** Titre déjà porté par l'intercalaire : une première diapo « titre seul » identique est omise. */
  coverTitle?: string,
): PresentSlide[] {
  const allSpecs = buildSlides(parseMarkdown(source));
  // Résumés de fin de fiche (« Points clés », « À retenir ») : ils répètent ce qui vient d'être dit
  // en classe ; ils restent dans la fiche des étudiant·es, mais ne sont pas projetés.
  const specs = allSpecs.filter((s) => !RECAP_TITLE.test(slideTitle(s.blocks) ?? ""));
  const first = specs[0];
  const sameAsCover =
    !!coverTitle &&
    !!first &&
    slideTitle(first.blocks)?.toLowerCase() === coverTitle.trim().toLowerCase();
  // Titre identique à la couverture : seul, la diapo est omise ; avec du contenu, on retire juste
  // le titre répété (le contenu reste).
  const shown =
    sameAsCover && first.blocks.length === 1
      ? specs.slice(1)
      : sameAsCover
        ? [{ ...first, blocks: first.blocks.slice(1), role: null }, ...specs.slice(1)]
        : specs;
  return shown.map(({ blocks, reminder, part, role, notes }) => ({
    section,
    notes: notes.length ? notes : undefined,
    label: slideTitle(blocks) ?? (reminder ? `${reminder} (suite)` : null),
    node: (
      <div className={`space-y-4 ${role ? ROLE_FRAME[role] : ""}`}>
        {role ? (
          <p className="text-primary text-2xl font-bold tracking-widest uppercase">
            {ROLE_LABELS[role]}
          </p>
        ) : null}
        {reminder || (part && part.index > 1) ? (
          <p className="text-muted-foreground text-2xl">
            {reminder}
            {part && part.index > 1 ? (
              <span>
                {reminder ? " · " : ""}suite {part.index}/{part.total}
              </span>
            ) : null}
          </p>
        ) : null}
        <Markdown
          source=""
          blocks={blocks}
          headingLevel={2}
          size="present"
          resolveImageSrc={resolveSrc}
        />
      </div>
    ),
  }));
}

/** « retro-boucle.png » → « retro boucle » : un nom de fichier n'est ni un titre ni un alt. */
const readableFileName = (name: string) =>
  name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .trim() || name;

/** Intercalaire + contenu + lien + fichiers joints d'une ressource. */
export function resourceSlides(section: number, resource: Tables<"resource">): PresentSlide[] {
  const slides: PresentSlide[] = [
    coverSlide(section, {
      eyebrow: resource.kind ? KIND_LABELS[resource.kind] : "Ressource",
      title: resource.title,
      subtitle: resource.description,
    }),
  ];

  if (resource.content) {
    slides.push(
      ...markdownSlides(
        section,
        resource.content,
        (src) => resolveImageSrc(resource.id, src),
        resource.title,
      ),
    );
  }

  if (resource.url) {
    slides.push({
      section,
      label: "Lien",
      node: (
        <div className="space-y-8">
          <h2 className="font-heading text-5xl font-semibold">Lien</h2>
          <a
            href={resource.url}
            target="_blank"
            rel="noreferrer"
            className="text-primary inline-flex items-center gap-3 text-4xl break-all underline underline-offset-4"
          >
            {resource.url}
            <ExternalLink aria-hidden className="size-8 shrink-0" />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
        </div>
      ),
    });
  }

  const files = parseResourceFiles(resource.files);
  const others = [];
  // Une image déjà placée dans le texte a sa diapo : on ne la rajoute pas à la fin.
  const inText = new Set(
    parseMarkdown(resource.content ?? "").flatMap((b) =>
      b.type === "image" ? [decodeURIComponent(b.src.split(/[?#]/)[0].split("/").pop() ?? "")] : [],
    ),
  );
  for (const file of files) {
    if (
      isImageMime(file.mime) &&
      (inText.has(file.name) || inText.has(file.name.replace("-clair.", ".")))
    ) {
      continue;
    }
    const url = resourceFileUrl(resource.id, file.name);
    if (isImageMime(file.mime)) {
      const readable = readableFileName(file.name);
      slides.push({
        section,
        label: readable,
        node: (
          // eslint-disable-next-line @next/next/no-img-element -- fichier privé ou image de taille inconnue
          <img
            src={url}
            alt={readable}
            decoding="async"
            className="mx-auto max-h-[75vh] max-w-full rounded-md"
          />
        ),
      });
    } else if (file.mime === "application/pdf") {
      slides.push({
        section,
        label: file.name,
        node: (
          <div className="space-y-3">
            <iframe src={url} title={file.name} className="h-[75vh] w-full rounded-md border" />
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-lg underline underline-offset-2"
            >
              Ouvrir « {file.name} » dans un nouvel onglet
            </a>
          </div>
        ),
      });
    } else {
      others.push(file);
    }
  }
  if (others.length) {
    slides.push({
      section,
      label: "Fichiers",
      node: (
        <div className="space-y-8">
          <h2 className="font-heading text-5xl font-semibold">Fichiers</h2>
          <ul className="space-y-4 text-3xl">
            {others.map((file) => (
              <li key={file.path}>
                <a
                  href={resourceFileUrl(resource.id, file.name, true)}
                  className="inline-flex items-center gap-3 underline underline-offset-4"
                >
                  <FileText aria-hidden className="size-8" />
                  {file.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ),
    });
  }

  return slides;
}

/** Sujet d'une évaluation prêt à projeter (contenu étudiant·es uniquement). */
export interface SubjectDeckInput {
  title: string;
  type: string | null;
  durationMinutes: number | null;
  sections: SubjectSection[];
  /** Critères de la grille annoncés : libellé et barème, jamais de note. */
  criteria: { label: string; points: number; bonus: boolean }[];
  /** Le cadre (quand, avec qui, rendu, notation) projeté d'abord. */
  cadre?: { eyebrow: string; heading: string; blocks: CadreBlock[] };
  /** La grille, un critère par diapositive avec ses paliers. */
  grid?: {
    eyebrow: string;
    total: number;
    maxScore: number;
    axes: {
      label: string | null;
      points: number;
      criteria: {
        label: string;
        weight: number;
        bonus: boolean;
        levels: { points: number; description: string }[];
      }[];
    }[];
  };
}

/**
 * Diapositives du sujet d'une évaluation : intercalaire, puis objectif, consigne, rendu attendu et
 * ce qui sera évalué (avec les critères de la grille). Les fichiers joints ne sont ni affichés ni
 * projetés : ils se téléchargent depuis la page de l'évaluation.
 */
export function subjectSlides(section: number, subject: SubjectDeckInput): PresentSlide[] {
  const slides: PresentSlide[] = [
    coverSlide(section, {
      eyebrow: subject.type ? `Sujet · ${subject.type}` : "Sujet",
      title: subject.title,
      subtitle: subject.durationMinutes ? `Durée : ${subject.durationMinutes} min` : null,
    }),
  ];
  for (const part of subject.sections) {
    slides.push(...markdownSlides(section, `## ${part.heading}\n\n${part.text}`));
    if (part.key === "evaluated" && subject.criteria.length) {
      slides.push(criteriaSlide(section, subject.criteria));
    }
  }
  if (!subject.sections.some((p) => p.key === "evaluated") && subject.criteria.length) {
    slides.push({
      ...criteriaSlide(section, subject.criteria),
    });
  }
  return slides;
}

/** Le cadre de l'évaluation, projeté à part du sujet (sa propre section du déroulé). */
export function cadreSlides(section: number, subject: SubjectDeckInput): PresentSlide[] {
  return subject.cadre ? [cadreSlide(section, subject.cadre)] : [];
}

/** La grille de correction projetée, un critère par diapositive (sa propre section). */
export function gridSlidesOf(section: number, subject: SubjectDeckInput): PresentSlide[] {
  return subject.grid ? gridSlides(section, subject.grid) : [];
}

/** Le cadre de l'évaluation : grands blocs quand / avec qui / rendu / notation, contraste fort. */
function cadreSlide(
  section: number,
  cadre: { eyebrow: string; heading: string; blocks: CadreBlock[] },
): PresentSlide {
  return {
    section,
    label: "Ce que vous devez faire",
    node: (
      <div className="space-y-8">
        <div>
          <p className="text-primary text-2xl font-bold tracking-widest uppercase">
            {cadre.eyebrow}
          </p>
          <h2 className="font-heading mt-2 text-6xl leading-tight font-bold text-balance">
            {cadre.heading}
          </h2>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cadre.blocks.map((b) => (
            <div
              key={b.key}
              className={`rounded-xl border-2 p-6 ${b.key_ ? "border-primary bg-primary/15" : "bg-card"} ${b.wide ? "sm:col-span-2" : ""}`}
            >
              <dt className="text-primary text-xl font-bold tracking-widest uppercase">
                {b.label}
              </dt>
              <dd className="mt-1">
                <span
                  className={`font-heading block leading-tight font-bold ${b.wide ? "text-4xl" : "text-5xl"}`}
                >
                  {b.value}
                </span>
                {b.sub ? (
                  <span className="text-muted-foreground mt-1 block text-2xl">{b.sub}</span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-muted-foreground text-xl">Une question ? Levez la main.</p>
      </div>
    ),
  };
}

/** La grille projetée : un critère par diapositive, ses paliers côte à côte (le meilleur en avant). */
function gridSlides(section: number, grid: NonNullable<SubjectDeckInput["grid"]>): PresentSlide[] {
  const all = grid.axes.flatMap((a) => a.criteria.map((c) => ({ axis: a, criterion: c })));
  return all.map(({ axis, criterion }, i) => ({
    section,
    label: criterion.label,
    node: (
      <div className="space-y-6">
        <p className="text-primary text-2xl font-bold tracking-widest uppercase">{grid.eyebrow}</p>
        {axis.label ? (
          <div>
            <h2 className="font-heading text-5xl font-bold">{axis.label}</h2>
            <p className="text-muted-foreground mt-1 text-3xl">
              {axis.points} points sur {grid.maxScore}
            </p>
          </div>
        ) : null}
        <h3 className="font-heading text-4xl font-bold">
          {criterion.label}
          <span className="text-muted-foreground ml-3 text-3xl font-semibold">
            {criterion.weight} point{criterion.weight > 1 ? "s" : ""}
            {criterion.bonus ? " · bonus" : ""}
          </span>
        </h3>
        {criterion.levels.length ? (
          <ul className="grid gap-4 md:grid-cols-4">
            {criterion.levels.map((l, li) => (
              <li
                key={li}
                className={`rounded-xl border-2 p-5 ${li === 0 ? "border-primary bg-primary/15" : "bg-card"}`}
              >
                <span className="font-heading text-6xl leading-none font-bold">
                  {l.points}
                  <small className="text-muted-foreground ml-2 text-3xl font-semibold">
                    pt{l.points > 1 ? "s" : ""}
                  </small>
                </span>
                <span className="mt-3 block text-2xl leading-snug">{l.description}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-3xl">Note libre de 0 à {criterion.weight}.</p>
        )}
        <p className="text-muted-foreground text-xl">
          Critère {i + 1} sur {all.length}
        </p>
      </div>
    ),
  }));
}

function criteriaSlide(
  section: number,
  criteria: { label: string; points: number; bonus: boolean }[],
): PresentSlide {
  return listSlide(
    section,
    "Critères de la grille",
    criteria.map(
      (c) => `${c.label} — ${c.points} pt${c.points > 1 ? "s" : ""}${c.bonus ? " (bonus)" : ""}`,
    ),
  );
}
