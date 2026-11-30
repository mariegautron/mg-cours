"use client";

import { useEffect, useState } from "react";
import { Tabs } from "radix-ui";

export interface ObjectTab {
  key: string;
  label: string;
  content: React.ReactNode;
}

/**
 * Onglets d'un objet. Tous les contenus restent montés (une saisie en cours n'est pas perdue) et un
 * lien vers une ancre (« #dayj-top ») ouvre l'onglet qui la contient.
 */
export function ObjectTabs({
  label,
  actionId,
  tabs,
}: {
  label: string;
  /** Identifiant des onglets pour le suivi des clics. */
  actionId: string;
  tabs: readonly ObjectTab[];
}) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");

  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      const key = target?.closest<HTMLElement>("[data-object-tab]")?.dataset.objectTab;
      if (!target || !key) return;
      setActive(key);
      // L'onglet n'est visible qu'après le rendu suivant.
      window.setTimeout(() => target.scrollIntoView({ block: "start" }), 0);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  if (tabs.length === 1) return tabs[0].content;
  return (
    <Tabs.Root value={active} onValueChange={setActive} className="space-y-3">
      <Tabs.List
        aria-label={label}
        data-action={actionId}
        className="flex flex-wrap gap-x-1.5 gap-y-3.5"
      >
        {tabs.map((t) => (
          <Tabs.Trigger
            key={t.key}
            value={t.key}
            className="text-muted-foreground hover:text-foreground data-[state=active]:border-btn-border data-[state=active]:bg-sidebar-accent data-[state=active]:text-foreground relative inline-flex h-7.5 cursor-pointer items-center rounded-lg border border-transparent px-3 text-[0.8125rem] font-medium after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-['']"
          >
            {t.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map((t) => (
        <Tabs.Content
          key={t.key}
          value={t.key}
          forceMount
          hidden={t.key !== active}
          data-object-tab={t.key}
          className="space-y-3"
        >
          {t.content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
