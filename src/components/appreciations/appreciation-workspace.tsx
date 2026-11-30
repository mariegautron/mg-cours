"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
  AppreciationEditor,
  type AppreciationEditorHandle,
} from "@/components/appreciations/appreciation-editor";
import { Button } from "@/components/ui/button";
import { REVIEW_FILTER_LABELS, type ReviewStatus } from "@/lib/appreciations/review";

type Filter = ReviewStatus | "all";
type EditorProps = Omit<React.ComponentProps<typeof AppreciationEditor>, "ref" | "nextHref">;

/**
 * Fiche d'appréciation sur un écran : en haut la personne, le filtre et l'avancement ; à gauche ce
 * que Marie sait, à droite le texte. Changer de personne enregistre d'abord.
 */
export function AppreciationWorkspace({
  position,
  total,
  validated,
  filter,
  filterHrefs,
  prev,
  next,
  basis,
  editor,
}: {
  position: number;
  total: number;
  validated: number;
  filter: Filter;
  filterHrefs: Record<Filter, string>;
  prev: { href: string; name: string } | null;
  next: { href: string; name: string } | null;
  basis: React.ReactNode;
  editor: EditorProps;
}) {
  const router = useRouter();
  const editorRef = useRef<AppreciationEditorHandle>(null);
  const [leaving, setLeaving] = useState(false);

  async function go(href: string) {
    setLeaving(true);
    // Rien n'est perdu : si l'enregistrement échoue, on reste sur la fiche avec le texte.
    if (await (editorRef.current?.flush() ?? Promise.resolve(true))) router.push(href);
    setLeaving(false);
  }

  const step = (target: { href: string; name: string } | null, label: string) => (
    <Button
      type="button"
      size="touch"
      variant="secondary"
      disabled={!target || leaving}
      onClick={() => target && void go(target.href)}
    >
      {label}
      {target ? <span className="sr-only"> : {target.name}</span> : null}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-var(--work-offset,12rem))] lg:min-h-112">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1>
            {editor.firstName} {editor.lastName}
          </h1>
          <p className="text-muted-foreground text-sm">
            Personne {position}/{total} · {validated}/{total} validée{validated > 1 ? "s" : ""}
          </p>
        </div>
        <nav aria-label="Passer en revue" className="flex flex-wrap gap-1 text-sm">
          {(Object.keys(REVIEW_FILTER_LABELS) as Filter[]).map((f) => (
            <Link
              key={f}
              href={filterHrefs[f]}
              aria-current={filter === f ? "true" : undefined}
              onClick={(e) => {
                e.preventDefault();
                void go(filterHrefs[f]);
              }}
              className="aria-[current]:border-btn-border aria-[current]:bg-sidebar-accent focus-visible:ring-ring inline-flex min-h-11 items-center rounded-lg border border-transparent px-2.5 focus-visible:ring-2 focus-visible:outline-none"
            >
              {REVIEW_FILTER_LABELS[f]}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          {step(prev, "Précédente")}
          {step(next, "Suivante")}
        </div>
      </header>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
        <section
          aria-labelledby="basis-title"
          tabIndex={0}
          className="bg-card focus-visible:ring-ring min-h-0 space-y-3 rounded-xl border px-4 py-3 focus-visible:ring-2 focus-visible:outline-none max-lg:order-last lg:overflow-y-auto"
        >
          <h2 id="basis-title" className="text-sm font-semibold">
            Ce que tu sais
          </h2>
          {basis}
        </section>
        <AppreciationEditor
          {...editor}
          key={editor.studentId}
          nextHref={next?.href ?? null}
          ref={editorRef}
        />
      </div>
    </div>
  );
}
