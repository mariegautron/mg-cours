import Link from "next/link";
import { Ellipsis } from "lucide-react";

import { PageTabs } from "@/components/nav/place-nav";
import { Button } from "@/components/ui/button";
import { DisclosureMenu } from "@/components/ui/disclosure-menu";
import { cn } from "@/lib/utils";

interface ActionBase {
  /** Identifiant stable (`data-action`) : suivi des clics et tests à la main. */
  id: string;
}

/** Action d'une page : un lien, un bouton, ou un composant tout prêt (formulaire, confirmation). */
export type HeaderAction = ActionBase &
  (
    | { label: string; href: string; icon?: React.ReactNode; newTab?: boolean }
    | { label: string; onClick: () => void; icon?: React.ReactNode; disabled?: boolean }
    | { element: React.ReactNode }
  );

/** Action du menu « Plus » ; les dangereuses sont rangées en dernier, sous un filet. */
export type MenuAction = HeaderAction & { danger?: boolean };

/** Deux boutons secondaires au plus : un troisième est une erreur de type. */
export type SecondaryActions =
  | readonly []
  | readonly [HeaderAction | null]
  | readonly [HeaderAction | null, HeaderAction | null];

function ActionButton({
  action,
  variant,
}: {
  action: HeaderAction;
  variant: "default" | "secondary";
}) {
  if ("element" in action) return <span data-action={action.id}>{action.element}</span>;
  if ("href" in action)
    return (
      <Button asChild size="lg" variant={variant} data-action={action.id}>
        <Link
          href={action.href}
          {...(action.newTab ? { target: "_blank", rel: "noopener" } : undefined)}
        >
          {action.icon}
          {action.label}
          {action.newTab ? <span className="sr-only"> (nouvel onglet)</span> : null}
        </Link>
      </Button>
    );
  return (
    <Button
      type="button"
      size="lg"
      variant={variant}
      disabled={action.disabled}
      onClick={action.onClick}
      data-action={action.id}
    >
      {action.icon}
      {action.label}
    </Button>
  );
}

const MENU_ITEM =
  "hover:bg-muted focus-visible:ring-ring flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 [&_svg]:size-4";

/** Menu « Plus » d'une page ou d'une ligne : utilisable au clavier, actions dangereuses à la fin. */
export function MoreMenu({
  items,
  srLabel,
  compact = false,
}: {
  items: readonly (MenuAction | null)[];
  /** Complément pour les lecteurs d'écran : « d'actions sur Étude de cas ». */
  srLabel?: string;
  /** Bouton « ⋯ » sans texte, pour une ligne de liste. */
  compact?: boolean;
}) {
  const shown = items.filter((i): i is MenuAction => i !== null);
  if (shown.length === 0) return null;
  const safe = shown.filter((i) => !i.danger);
  const danger = shown.filter((i) => i.danger);
  const item = (action: MenuAction) => (
    <li key={action.id} data-action={action.id}>
      {"element" in action ? (
        action.element
      ) : "href" in action ? (
        <Link
          href={action.href}
          className={cn(MENU_ITEM, action.danger && "text-destructive")}
          {...(action.newTab ? { target: "_blank", rel: "noopener" } : undefined)}
        >
          {action.icon}
          {action.label}
          {action.newTab ? <span className="sr-only"> (nouvel onglet)</span> : null}
        </Link>
      ) : (
        <button
          type="button"
          onClick={action.onClick}
          disabled={action.disabled}
          className={cn(MENU_ITEM, action.danger && "text-destructive")}
        >
          {action.icon}
          {action.label}
        </button>
      )}
    </li>
  );
  return (
    <DisclosureMenu
      label={
        <>
          <Ellipsis aria-hidden className="size-4" />
          <span className={compact ? "sr-only" : undefined}>Plus</span>
        </>
      }
      srLabel={srLabel}
      chevron={false}
      className={compact ? "border-transparent px-2" : undefined}
      panelClassName="right-0"
    >
      <ul className="space-y-1">{safe.map(item)}</ul>
      {danger.length > 0 ? (
        <ul className={cn("space-y-1", safe.length > 0 && "mt-1 border-t pt-1")}>
          {danger.map(item)}
        </ul>
      ) : null}
    </DisclosureMenu>
  );
}

/**
 * En-tête de page commun : titre, ligne de métadonnées, et les actions rangées par importance. Un
 * seul bouton plein (`primary`), deux secondaires au plus, le reste dans « Plus ». Une action
 * `null` n'est pas affichée (elle n'a pas lieu d'être maintenant). Les onglets de la section sont
 * posés sous le titre ; le fil d'Ariane vient de `PlaceNav`.
 */
export function PageHeader({
  title,
  status,
  meta,
  primary = null,
  secondary = [],
  more = [],
  help,
  children,
}: {
  title: React.ReactNode;
  /** Pastille de statut, à côté du titre. */
  status?: React.ReactNode;
  /** Ligne de métadonnées : « 21 h de cours · 3 notes exigées » (chiffres en <strong>). */
  meta?: React.ReactNode;
  primary?: HeaderAction | null;
  secondary?: SecondaryActions;
  more?: readonly (MenuAction | null)[];
  /** Aide repliable. */
  help?: React.ReactNode;
  /** À droite du titre, quand la page n'a pas de bouton (bulle de Margot). */
  children?: React.ReactNode;
}) {
  return (
    <div data-page-header className="space-y-3.5">
      <header className="flex min-h-14.5 flex-wrap items-start gap-x-4 gap-y-3 md:flex-nowrap">
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1>{title}</h1>
            {status}
          </div>
          {meta ? (
            <p className="text-muted-foreground [&_strong]:text-foreground mt-1 text-[0.8125rem] [&_strong]:font-semibold">
              {meta}
            </p>
          ) : null}
          {help ? (
            <details className="text-muted-foreground text-sm">
              <summary className="inline-flex min-h-11 cursor-pointer items-center">
                <span
                  aria-hidden
                  className="mr-1 inline-flex size-5 items-center justify-center rounded-full border text-xs"
                >
                  ?
                </span>
                Aide
              </summary>
              <div className="pb-2">{help}</div>
            </details>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end">
          {children}
          <MoreMenu items={more} srLabel="d’actions sur cette page" />
          {secondary.map((action) =>
            action ? <ActionButton key={action.id} action={action} variant="secondary" /> : null,
          )}
          {primary ? <ActionButton action={primary} variant="default" /> : null}
        </div>
      </header>
      <PageTabs />
    </div>
  );
}
