import { cn } from "@/lib/utils";

/**
 * Cadre commun : même largeur et mêmes marges pour la barre du haut et toutes les pages. Aucune page
 * ne pose sa propre largeur ; une largeur de lecture se pose sur un bloc (ou `.page-reading`).
 */
export const PAGE_FRAME = "mx-auto w-full max-w-[160rem] px-4 md:px-8";

interface LayoutBlock {
  className?: string;
  children: React.ReactNode;
}

/** Pleine largeur du cadre : listes, tableaux, Aujourd'hui, pages globales. */
export function FullLayout({ className, children }: LayoutBlock) {
  return <div className={cn("min-w-0 space-y-4", className)}>{children}</div>;
}

/**
 * Principal + côté : page de module, une évaluation, Espace étudiant·es, Clôture. Le côté fait
 * 340 px, 400 px dès 1800 px de large et 480 px dès 2400 px. Avec `split`, les blocs principaux
 * passent côte à côte dès 2400 px (un bloc garde toute la largeur avec `ultra:col-span-full`).
 */
export function MainSideLayout({
  side,
  split = false,
  className,
  children,
}: LayoutBlock & { side: React.ReactNode; split?: boolean }) {
  return (
    <div
      className={cn(
        "wide:grid-cols-[minmax(0,1fr)_25rem] ultra:grid-cols-[minmax(0,1fr)_30rem] grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.25rem]",
        className,
      )}
    >
      <div
        className={cn(
          "min-w-0 space-y-4",
          split &&
            "ultra:grid ultra:grid-cols-2 ultra:items-start ultra:gap-5 ultra:space-y-0 ultra:*:min-w-0",
        )}
      >
        {children}
      </div>
      <div className="min-w-0 space-y-4">{side}</div>
    </div>
  );
}

/** Colonnes de travail (liste, document, saisie) : 240 | reste | 440 px, puis 560 et 800 px. */
export const WORK_COLUMNS =
  "xl:grid-cols-[15rem_minmax(0,1fr)_27.5rem] wide:grid-cols-[16rem_minmax(0,1fr)_35rem] ultra:grid-cols-[20rem_minmax(0,1fr)_50rem]";

/**
 * Travail en trois colonnes (liste, document, saisie : voir `WORK_COLUMNS`). Hauteur de
 * l'écran sous la barre et l'en-tête, chaque colonne défile seule. Sous `xl`, la liste laisse la
 * place à `compact` (liste déroulante) et les colonnes s'empilent.
 */
export function WorkLayout({
  list,
  compact,
  side,
  className,
  children,
}: LayoutBlock & {
  list: React.ReactNode;
  compact: React.ReactNode;
  side: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-3", className)}>
      <div className="xl:hidden">{compact}</div>
      <div
        className={cn(
          "grid gap-4 xl:h-[calc(100dvh-15.5rem)] xl:min-h-120 xl:grid-rows-[minmax(0,1fr)]",
          WORK_COLUMNS,
        )}
      >
        <div className="min-h-0 min-w-0 overflow-y-auto max-xl:hidden [&>nav]:max-h-full">
          {list}
        </div>
        <div className="min-h-0 min-w-0 xl:overflow-y-auto">{children}</div>
        <div className="min-h-0 min-w-0 xl:overflow-y-auto">{side}</div>
      </div>
    </div>
  );
}
