import Link from "next/link";

import type { NavLink } from "@/lib/nav/places";
import { cn } from "@/lib/utils";

/** Sous-onglets d'une section : petits boutons de 30 px (zone cliquable de 44 px). */
export function SectionTabs({
  tabs,
  active,
  label,
}: {
  tabs: NavLink[];
  active: string | null;
  label: string;
}) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-x-1.5 gap-y-3.5">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key} className="flex">
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-7.5 items-center rounded-lg border px-3 text-[0.8125rem] font-medium after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-['']",
                  on
                    ? "border-btn-border bg-sidebar-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
