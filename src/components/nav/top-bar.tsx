"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, LogOut, Plus, Settings } from "lucide-react";

import { signOut } from "@/app/(app)/settings/actions";
import { LogoMark } from "@/components/mascot";
import { MODULE_ICONS } from "@/components/nav/nav-icons";
import { WorkBadge } from "@/components/nav/work-badge";
import { LinkPending } from "@/components/navigation-status";
import { GlobalSearch } from "@/components/search/global-search";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  GLOBAL_ENTRIES,
  moduleEntries,
  placeOf,
  sameSectionIn,
  type GlobalKey,
} from "@/lib/nav/places";
import { PAGE_FRAME } from "@/components/ui/layouts";
import { cn } from "@/lib/utils";

export interface ModuleChip {
  id: string;
  /** Nom court affiché, et nom complet (avec l'année en cas d'homonymes). */
  label: string;
  name: string;
  copies: number;
  total: number;
}

const MAX_CHIPS = 4;
const RIGHT_KEYS: readonly GlobalKey[] = ["modules", "students", "library", "billing"];
const RIGHT = GLOBAL_ENTRIES.filter((e) => RIGHT_KEYS.includes(e.key));

/** Dessiné à 34 px, zone cliquable de 44 px. */
const ITEM =
  "relative inline-flex h-8.5 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-[5px] after:content-['']";
const QUIET = "text-muted-foreground hover:text-foreground";
const CHIP = cn(ITEM, "hover:text-foreground min-w-0 shrink border px-3");

/**
 * Barre du haut (ordinateur et tablette). Rangée 1 : Aujourd'hui, modules en cours, pages globales.
 * Rangée 2, dans un module : ses sept entrées. Ce qui ne tient pas passe dans un menu ; jamais de
 * défilement horizontal. Au téléphone, la barre du bas prend le relais.
 */
export function TopBar({ modules, email }: { modules: ModuleChip[]; email: string }) {
  const pathname = usePathname();
  const place = placeOf(pathname);
  const openId = place?.moduleId ?? null;
  // Le module ouvert garde son jeton, même s'il n'est pas dans les quatre premiers.
  const first = modules.slice(0, MAX_CHIPS);
  const opened = modules.find((m) => m.id === openId);
  const chips =
    opened && !first.includes(opened) ? [...first.slice(0, MAX_CHIPS - 1), opened] : first;

  return (
    <header className="@container max-md:hidden">
      <div className="bg-topbar border-sidebar-border border-b">
        <nav
          aria-label="Menu principal"
          className={cn(PAGE_FRAME, "flex h-13 items-center gap-1.5")}
        >
          <Link
            href="/dashboard"
            aria-label="Marelle, aller à Aujourd’hui"
            className={cn(ITEM, "mr-2.5 px-0")}
          >
            <LogoMark className="size-6.5" />
            <span className="title-display text-[1.3125rem] leading-none lowercase">Marelle</span>
          </Link>
          <Link
            href="/dashboard"
            aria-current={place?.menu === "dashboard" ? "page" : undefined}
            className={cn(
              ITEM,
              place?.menu === "dashboard" ? "bg-sidebar-accent text-foreground" : QUIET,
            )}
          >
            Aujourd’hui
            <LinkPending />
          </Link>
          <ul
            aria-label="Mes modules en cours"
            className="border-sidebar-border ml-3.5 flex min-w-0 items-center gap-1.5 border-l pl-3.5"
          >
            {chips.map((m) => {
              const active = m.id === openId;
              return (
                <li key={m.id} className="flex min-w-0">
                  {/* Changer de module garde la section (Évaluations → Évaluations). */}
                  <Link
                    href={sameSectionIn(pathname, m.id)}
                    title={m.name}
                    aria-label={
                      m.total > 0
                        ? `${m.name}, ${m.total} chose${m.total > 1 ? "s" : ""} à faire`
                        : m.name
                    }
                    aria-current={active ? "true" : undefined}
                    data-action="bar-mods"
                    className={cn(
                      CHIP,
                      active
                        ? "border-primary bg-sidebar-accent text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <span className="truncate">{m.label}</span>
                    <WorkBadge count={m.total} active={active} label="à faire" />
                    <LinkPending />
                  </Link>
                </li>
              );
            })}
            <li className="flex">
              <Link
                href="/modules"
                aria-label="Tous les modules"
                title="Tous les modules"
                data-action="bar-mods"
                className={cn(CHIP, "text-muted-foreground")}
              >
                <Plus aria-hidden className="size-3.5" />
              </Link>
            </li>
          </ul>
          <span className="flex-1" />
          <ul className="hidden items-center gap-1.5 @min-[80rem]:flex">
            {RIGHT.map((e) => {
              const active = place?.menu === e.key && !openId;
              return (
                <li key={e.key}>
                  <Link
                    href={e.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(ITEM, active ? "bg-sidebar-accent text-foreground" : QUIET)}
                  >
                    {e.label}
                    <LinkPending />
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="@min-[80rem]:hidden">
            <MoreMenu
              label="Autres pages"
              items={RIGHT}
              activeKey={openId ? null : (place?.menu ?? null)}
            />
          </div>
          <GlobalSearch variant="bar" />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Réglages et compte"
              data-action="bar-account"
              className={cn(
                ITEM,
                "cursor-pointer",
                place?.menu === "settings" ? "bg-sidebar-accent text-foreground" : QUIET,
              )}
            >
              <Settings aria-hidden className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto">
              <p className="text-muted-foreground px-2 py-1 text-xs">{email}</p>
              <DropdownMenuItem asChild className="min-h-11 px-2">
                <Link href="/settings">
                  <Settings aria-hidden />
                  Réglages
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11 px-2" onSelect={() => void signOut()}>
                <LogOut aria-hidden />
                Se déconnecter
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>
      {openId ? (
        <ModuleTabs
          moduleId={openId}
          activeKey={place?.moduleEntry ?? null}
          copies={opened?.copies ?? 0}
          name={opened?.name}
        />
      ) : null}
    </header>
  );
}

/** Nombre d'entrées toujours visibles ; les autres passent dans « Plus » quand la place manque. */
const ALWAYS = 4;

function ModuleTabs({
  moduleId,
  activeKey,
  copies,
  name,
}: {
  moduleId: string;
  activeKey: string | null;
  copies: number;
  name?: string;
}) {
  const entries = moduleEntries(moduleId);
  const rest = entries.slice(ALWAYS);
  return (
    <div className="border-sidebar-border border-b">
      <nav
        aria-label={name ? `Menu du module ${name}` : "Menu du module"}
        className={cn(PAGE_FRAME, "flex h-11.5 items-end gap-0.5")}
      >
        {/* Le texte du premier onglet tombe sur la verticale du titre de page. */}
        <ul className="-ml-3.5 flex gap-0.5">
          {entries.map((e, i) => {
            const Icon = MODULE_ICONS[e.key];
            const active = e.key === activeKey;
            return (
              <li key={e.key} className={i >= ALWAYS ? "hidden @min-[62rem]:block" : undefined}>
                <Link
                  href={e.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "-mb-px inline-flex h-11.5 items-center gap-1.5 border-b-2 px-3.5 text-sm font-medium whitespace-nowrap",
                    active
                      ? "border-primary text-foreground [&_svg]:text-primary"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {e.label}
                  {e.key === "assessments" ? (
                    <WorkBadge
                      count={copies}
                      active
                      label={copies > 1 ? "copies à corriger" : "copie à corriger"}
                    />
                  ) : null}
                  <LinkPending />
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="flex h-11.5 items-center @min-[62rem]:hidden">
          <MoreMenu label="Plus" showLabel items={rest} activeKey={activeKey} />
        </div>
      </nav>
    </div>
  );
}

function MoreMenu({
  label,
  items,
  activeKey,
  showLabel = false,
}: {
  label: string;
  items: readonly { key: string; label: string; href: string }[];
  activeKey: string | null;
  showLabel?: boolean;
}) {
  const current = items.find((i) => i.key === activeKey);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={current ? `${label}, page ouverte : ${current.label}` : label}
        className={cn(
          ITEM,
          "cursor-pointer",
          current ? "bg-sidebar-accent text-foreground" : QUIET,
        )}
      >
        {showLabel ? (current ? `Plus · ${current.label}` : label) : null}
        <Ellipsis aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        {items.map((i) => (
          <DropdownMenuItem key={i.key} asChild className="min-h-11 px-2">
            <Link href={i.href} aria-current={i.key === activeKey ? "page" : undefined}>
              {i.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
