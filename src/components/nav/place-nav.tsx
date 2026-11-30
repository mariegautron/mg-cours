"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { SectionTabs } from "@/components/nav/section-tabs";
import { ACTION_LABELS, GLOBAL_ENTRIES, moduleEntries, placeOf, tabsOf } from "@/lib/nav/places";

/** Fin du fil d'Ariane fournie par la page (objet, puis sous-page éventuelle). */
type Crumb = { label: string; href?: string };

const Ctx = createContext<{
  crumbs: Crumb[];
  setCrumbs: (c: Crumb[]) => void;
}>({
  crumbs: [],
  setCrumbs: () => {},
});

export function PlaceNavProvider({ children }: { children: React.ReactNode }) {
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const value = useMemo(() => ({ crumbs, setCrumbs }), [crumbs]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * Déclare la fin du fil d'Ariane d'une page : l'objet (« Étude de cas », « Séance 3 · lun.
 * 17 nov. ») puis, si besoin, la sous-page (« Corriger »). Tous sauf le dernier sont des liens.
 */
export function ObjectCrumbs({
  items,
  base,
  subPages,
}: {
  items: Crumb[];
  /** Adresse de l'objet : sur une sous-page, l'objet devient un lien et la sous-page s'ajoute. */
  base?: string;
  /** Libellé de chaque sous-page, par premier segment sous `base` (« correct » → « Corriger »). */
  subPages?: Record<string, string>;
}) {
  const { setCrumbs } = useContext(Ctx);
  const pathname = usePathname();
  const all = [...items];
  if (base && pathname !== base && pathname.startsWith(`${base}/`)) {
    all[all.length - 1] = { ...all[all.length - 1], href: base };
    // Chaque niveau connu sous l'objet (« QCM en ligne », puis « Liens et suivi ») ; chacun est un
    // lien vers sa page, la dernière est la page affichée.
    const parts = pathname.slice(base.length + 1).split("/");
    for (let i = 1; i <= parts.length; i++) {
      const rel = parts.slice(0, i).join("/");
      const label = subPages?.[rel];
      if (label) all.push({ label, href: `${base}/${rel}` });
    }
    // Le dernier niveau reconnu est la page affichée (ex. une copie sous « quiz/attempts »).
    if (all.length > items.length) all[all.length - 1] = { ...all[all.length - 1], href: pathname };
  }
  const key = JSON.stringify(all);
  useEffect(() => {
    setCrumbs(JSON.parse(key) as Crumb[]);
    return () => setCrumbs([]);
  }, [key, setCrumbs]);
  return null;
}

/** Onglets de la section, sous le titre de la page. Rien sous un objet ou une page d'action. */
export function PageTabs() {
  const pathname = usePathname();
  const place = placeOf(pathname);
  const tabs = place ? tabsOf(place) : [];
  if (!place || tabs.length < 2 || !tabs.some((t) => t.href === pathname)) return null;
  return (
    <div data-page-tabs>
      <SectionTabs tabs={tabs} active={place.tab} label="Onglets de la section" />
    </div>
  );
}

/**
 * Fil d'Ariane et onglets de la page courante, lus dans la table de navigation unique
 * (lots N1-N2). Rien hors de l'appli (projection, espace étudiant·e).
 */
export function PlaceNav() {
  const pathname = usePathname();
  const { crumbs } = useContext(Ctx);
  const place = placeOf(pathname);
  if (!place) return null;

  // La barre du haut dit déjà le module et la section : le fil commence à l'entrée, et n'existe
  // que sous un objet ou une page d'action.
  const entry = place.moduleId
    ? moduleEntries(place.moduleId).find((e) => e.key === place.moduleEntry)
    : GLOBAL_ENTRIES.find((e) => e.key === place.menu);
  const trail: Crumb[] = entry ? [{ label: entry.label, href: entry.href }] : [];
  if (entry && place.crumbHref !== entry.href && place.tab)
    trail.push({ label: place.crumb, href: place.crumbHref });
  trail.push(...crumbs);
  // Page d'action plus bas que la section, sans objet déclaré : son libellé termine le fil.
  if (
    crumbs.length === 0 &&
    pathname !== place.crumbHref &&
    pathname.startsWith(`${place.crumbHref}/`)
  ) {
    const seg = pathname.split("/").pop() ?? "";
    if (ACTION_LABELS[seg]) trail.push({ label: ACTION_LABELS[seg] });
  }
  // Une sous-page sans objet déclaré (Modifier, Ajouter…) : la section reste un lien.
  const last = trail.length - 1;
  const isHere = (c: Crumb, i: number) => (c.href ? c.href === pathname : i === last);
  // Onglets seulement sur les pages qui sont elles-mêmes un onglet (pas sur une évaluation, un QCM…).
  const allTabs = tabsOf(place);
  const tabs = allTabs.some((t) => t.href === pathname) ? allTabs : [];
  const isSection = pathname === entry?.href || tabs.length > 0;
  const showTrail = !isSection && trail.length > 0;
  if (!showTrail && tabs.length < 2) return null;

  return (
    <div className={showTrail ? "mb-3.5" : "mb-3.5 group-has-[[data-page-tabs]]/page:hidden"}>
      {showTrail ? (
        <nav aria-label="Fil d’Ariane" className="text-muted-foreground -my-2.5 text-[0.8125rem]">
          <ol className="flex flex-wrap items-center gap-1">
            {trail.map((c, i) => (
              <li key={`${i}-${c.label}`} className="flex items-center gap-1">
                {i > 0 ? <ChevronRight aria-hidden className="size-3.5" /> : null}
                {c.href && !isHere(c, i) ? (
                  <Link
                    href={c.href}
                    className="hover:text-foreground inline-flex min-h-11 items-center underline-offset-2 hover:underline"
                  >
                    {c.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isHere(c, i) ? "page" : undefined}
                    className="text-foreground inline-flex min-h-11 items-center"
                  >
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      {/* Page sans en-tête commun : les onglets restent au-dessus. Sinon `PageHeader` les pose sous
          le titre, et ceux-ci sont masqués. */}
      <div className="group-has-[[data-page-tabs]]/page:hidden">
        <SectionTabs tabs={tabs} active={place.tab} label="Onglets de la section" />
      </div>
    </div>
  );
}
