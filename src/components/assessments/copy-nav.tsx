"use client";

import { useEffect, useRef } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { AvatarInitials } from "@/components/ui/avatar-initials";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface NavCopy {
  id: string;
  name: string;
  /** Corrigée (ou absence posée). */
  done: boolean;
  /** Précision lue avec le nom : « corrigée », « 2/4 », « à corriger ». */
  detail: string;
  /** Pastille colorée : publié, prêt, en cours, pas commencé (toujours dit aussi par `detail`). */
  tone?: "published" | "ready" | "todo" | "idle";
}

const DOT = {
  published: "bg-status-published",
  ready: "bg-status-ready",
  todo: "bg-status-todo",
  idle: "bg-status-idle",
} as const;

/** Choix de la copie en liste déroulante, quand la liste de gauche n'a pas la place. */
export function CopySelect({
  copies,
  currentId,
  onSelect,
}: {
  copies: readonly NavCopy[];
  currentId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <label className="relative inline-block">
      <span className="sr-only">Copie affichée</span>
      <select
        value={currentId}
        onChange={(e) => onSelect(e.target.value)}
        className="border-btn-border bg-secondary h-9 max-w-56 appearance-none rounded-lg border pr-9 pl-3 text-sm font-medium"
      >
        {copies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} · {c.detail}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-2.5 right-3 size-4" />
    </label>
  );
}

/**
 * En-tête d'un écran de correction : la copie ouverte, les vues, et « Précédente » / « Copie
 * suivante », toujours en haut à droite. Sous 1 280 px, la liste des copies est un menu.
 */
export function CopyHeader({
  title,
  copies,
  currentId,
  onSelect,
  children,
}: {
  title: string;
  copies: readonly NavCopy[];
  currentId: string;
  onSelect: (id: string) => void;
  /** Vues (« Par copie », « Par critère »), avant les boutons. */
  children?: React.ReactNode;
}) {
  const index = copies.findIndex((c) => c.id === currentId);
  const prev = copies[index - 1];
  const next = copies[index + 1];
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="min-w-0">
        {title}{" "}
        <span className="text-muted-foreground font-sans text-sm font-medium tracking-normal">
          copie {index + 1} / {copies.length}
        </span>
      </h1>
      {children}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <span className="xl:hidden">
          <CopySelect copies={copies} currentId={currentId} onSelect={onSelect} />
        </span>
        <Button
          type="button"
          variant="secondary"
          disabled={!prev}
          data-action="co-prev"
          onClick={() => prev && onSelect(prev.id)}
        >
          <ChevronLeft aria-hidden />
          Précédente
          {prev ? <span className="sr-only"> : {prev.name}</span> : null}
        </Button>
        <Button
          type="button"
          disabled={!next}
          data-action="co-next"
          onClick={() => next && onSelect(next.id)}
        >
          Copie suivante
          {next ? <span className="sr-only"> : {next.name}</span> : null}
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </header>
  );
}

/** Liste des copies (15 rem), défilante à part. Remplacée par le menu sous 1 280 px. */
export function CopyRail({
  copies,
  currentId,
  onSelect,
}: {
  copies: readonly NavCopy[];
  currentId: string;
  onSelect: (id: string) => void;
}) {
  const current = useRef<HTMLButtonElement>(null);
  // La copie ouverte reste visible dans la liste, sans faire défiler la page.
  useEffect(() => {
    const el = current.current;
    const list = el?.closest("nav");
    if (!el || !list) return;
    const a = el.getBoundingClientRect();
    const b = list.getBoundingClientRect();
    if (a.top < b.top) list.scrollTop -= b.top - a.top;
    else if (a.bottom > b.bottom) list.scrollTop += a.bottom - b.bottom;
  }, [currentId]);

  return (
    <nav
      aria-label="Copies"
      className="bg-card min-h-0 overflow-y-auto rounded-xl border py-2 max-xl:hidden"
    >
      <ul>
        {copies.map((c) => {
          const on = c.id === currentId;
          return (
            <li key={c.id}>
              <button
                ref={on ? current : undefined}
                type="button"
                aria-current={on ? "true" : undefined}
                title={c.name}
                onClick={() => onSelect(c.id)}
                className={cn(
                  "flex min-h-9 w-full cursor-pointer items-center gap-2 border-l-2 px-2.5 py-1.5 text-left text-[0.8125rem] -outline-offset-3",
                  on
                    ? "border-primary bg-sidebar-accent text-foreground"
                    : "text-muted-foreground hover:bg-row-hover hover:text-foreground border-transparent",
                )}
              >
                {c.tone ? (
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", DOT[c.tone])} />
                ) : (
                  <AvatarInitials name={c.name} />
                )}
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span className="sr-only"> : {c.detail}</span>
                {c.done ? (
                  <Check aria-hidden className="text-status-ready-fg size-3.5 shrink-0" />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Vues d'un écran de correction, en petits boutons (30 px, zone cliquable de 44 px). */
export function ViewSwitch<V extends string>({
  views,
  value,
  onChange,
}: {
  views: readonly (readonly [V, string])[];
  value: V;
  onChange: (view: V) => void;
}) {
  return (
    <div role="group" aria-label="Vue" data-action="co-view" className="flex flex-wrap gap-1.5">
      {views.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="text-muted-foreground hover:text-foreground aria-pressed:border-btn-border aria-pressed:bg-sidebar-accent aria-pressed:text-foreground relative inline-flex h-7.5 cursor-pointer items-center rounded-lg border border-transparent px-3 text-[0.8125rem] font-medium after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-['']"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
