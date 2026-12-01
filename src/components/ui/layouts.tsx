import { cn } from "@/lib/utils";

/**
 * Cadre commun : même largeur et mêmes marges pour la barre du haut et toutes les pages. Aucune page
 * ne pose sa propre largeur ; une largeur de lecture se pose sur un bloc (ou `.page-reading`).
 */
export const PAGE_FRAME = "mx-auto w-full max-w-[120rem] px-4 md:px-8";

interface LayoutBlock {
  className?: string;
  children: React.ReactNode;
}

/** Pleine largeur du cadre : listes, tableaux, Aujourd'hui, pages globales. */
export function FullLayout({ className, children }: LayoutBlock) {
  return <div className={cn("min-w-0 space-y-4", className)}>{children}</div>;
}

/** Principal + côté (340 px à 1366) : page de module, une évaluation, Espace étudiant·es, Clôture. */
export function MainSideLayout({
  side,
  className,
  children,
}: LayoutBlock & { side: React.ReactNode }) {
  return (
    <div className={cn("grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.25rem]", className)}>
      <div className="min-w-0 space-y-4">{children}</div>
      <div className="min-w-0 space-y-4">{side}</div>
    </div>
  );
}

/**
 * Travail en trois colonnes (liste, document, saisie : 240 | reste | 440 px à 1366). Hauteur de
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
      <div className="grid gap-4 xl:h-[calc(100dvh-15.5rem)] xl:min-h-120 xl:grid-cols-[15rem_minmax(0,1fr)_27.5rem] xl:grid-rows-[minmax(0,1fr)]">
        <div className="min-h-0 min-w-0 overflow-y-auto max-xl:hidden [&>nav]:max-h-full">
          {list}
        </div>
        <div className="min-h-0 min-w-0 xl:overflow-y-auto">{children}</div>
        <div className="min-h-0 min-w-0 xl:overflow-y-auto">{side}</div>
      </div>
    </div>
  );
}
