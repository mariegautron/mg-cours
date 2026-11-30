import { KpiBand } from "@/components/ui/kpi-band";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { FileUp, Plus } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { DownloadButton } from "@/components/download-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PAGE_SIZE, paginate, questionFlags } from "@/lib/questions/flags";
import { filterQuestions, readQuestionFilters } from "@/lib/questions/filter";
import { questionOrigins } from "@/lib/questions/link-queries";
import { originLabel } from "@/lib/questions/links";
import { listQuestions } from "@/lib/questions/queries";
import { QUESTION_TYPES, QUESTION_TYPE_LABELS } from "@/lib/questions/types";

export const metadata: Metadata = { title: "Banque de questions" };

const SELECT_CLASS = "border-input h-8 rounded-lg border bg-field px-2.5 text-sm";

export default async function QuestionsPage({ searchParams }: PageProps<"/questions">) {
  const filters = readQuestionFilters(await searchParams);
  const [all, origins] = await Promise.all([listQuestions(), questionOrigins()]);
  const rawParams = await searchParams;
  const requestedPage = Number(Array.isArray(rawParams.page) ? rawParams.page[0] : rawParams.page);
  const shown = filterQuestions(all, filters);
  const flags = questionFlags(all);
  const paged = paginate(shown, requestedPage);
  const toDefine = all.filter((q) => flags.get(q.id)?.undefinedAnswer).length;
  const duplicates = all.filter((q) => (flags.get(q.id)?.duplicateOf ?? 0) > 0).length;
  const pageHref = (n: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({
      q: filters.q,
      type: filters.type,
      tag: filters.tag,
      category: filters.category,
      archived: filters.archived ? "1" : "",
    })) {
      if (v) params.set(k, v);
    }
    if (n > 1) params.set("page", String(n));
    const qs = params.toString();
    return qs ? `/questions?${qs}` : "/questions";
  };
  const active = all.filter((q) => !q.archived_at);
  const categories = [...new Set(active.map((q) => q.category))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
  const tags = [...new Set(active.flatMap((q) => q.tags))].sort((a, b) => a.localeCompare(b, "fr"));
  const exportQuery = new URLSearchParams(
    Object.entries({
      q: filters.q,
      category: filters.category,
      type: filters.type,
      tag: filters.tag,
    }).filter(([, v]) => v),
  ).toString();

  const countOf = (c: string) => active.filter((q) => q.category === c).length;
  const chipHref = (category: string) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({
      q: filters.q,
      type: filters.type,
      tag: filters.tag,
      archived: filters.archived ? "1" : "",
      category,
    })) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `/questions?${qs}` : "/questions";
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Questions"
        meta="Chaque QCM en tire au hasard, dans un ordre différent pour chaque personne."
        primary={{
          id: "qu-add",
          label: "Ajouter une question",
          href: "/questions/new",
          icon: <Plus aria-hidden />,
        }}
        more={[
          {
            id: "qu-imp",
            label: "Importer (Moodle XML)",
            href: "/questions/import",
            icon: <FileUp aria-hidden />,
          },
          shown.length > 0
            ? {
                id: "qu-exp",
                element: (
                  <DownloadButton
                    href={`/api/questions/export${exportQuery ? `?${exportQuery}` : ""}`}
                    kind="xml"
                    doneLabel="Questions exportées."
                  >
                    Exporter (Moodle XML)
                  </DownloadButton>
                ),
              }
            : null,
        ]}
      />
      <KpiBand
        label="Chiffres de la banque de questions"
        items={[
          { label: active.length > 1 ? "questions" : "question", value: active.length },
          { label: categories.length > 1 ? "thèmes" : "thème", value: categories.length },
          { label: "sans réponse définie", value: toDefine },
          { label: "en double", value: duplicates },
        ]}
      />
      {toDefine > 0 || duplicates > 0 ? (
        <p role="status" className="border-status-todo bg-muted rounded-xl border p-3 text-sm">
          {toDefine > 0
            ? `${toDefine} question${toDefine > 1 ? "s" : ""} sans réponse définie (jamais tirée${toDefine > 1 ? "s" : ""}). `
            : ""}
          {duplicates > 0
            ? `${duplicates} question${duplicates > 1 ? "s" : ""} en double (même énoncé).`
            : ""}
        </p>
      ) : null}

      <nav aria-label="Thèmes" className="flex flex-wrap gap-2">
        {[
          { label: `Tous les thèmes · ${active.length}`, value: "" },
          ...categories.map((c) => ({
            label: `${c || "Sans catégorie"} · ${countOf(c)}`,
            value: c,
          })),
        ].map((c) => {
          const current = filters.category === c.value;
          return (
            <Link
              key={c.value || "all"}
              href={chipHref(c.value)}
              aria-current={current ? "true" : undefined}
              className={`focus-visible:ring-ring relative inline-flex h-8 items-center rounded-lg border px-3 text-[0.8125rem] font-medium after:absolute after:inset-x-0 after:-inset-y-[6px] after:content-[''] focus-visible:ring-2 focus-visible:outline-none ${current ? "bg-primary text-primary-foreground border-transparent" : "bg-muted/40"}`}
            >
              {c.label}
            </Link>
          );
        })}
      </nav>

      <form role="search" aria-label="Filtrer les questions" className="space-y-2">
        <input type="hidden" name="category" value={filters.category} />
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="q">Recherche</Label>
            <Input id="q" name="q" type="search" defaultValue={filters.q} />
          </div>
          <Button type="submit" variant="secondary" size="touch">
            Filtrer
          </Button>
        </div>
        <details>
          <summary className="focus-visible:ring-ring flex min-h-11 cursor-pointer items-center rounded-sm text-sm font-medium focus-visible:ring-2 focus-visible:outline-none">
            Plus de filtres
          </summary>
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <div className="space-y-1">
              <Label htmlFor="type">Type</Label>
              <select id="type" name="type" defaultValue={filters.type} className={SELECT_CLASS}>
                <option value="">Tous</option>
                {QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {QUESTION_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tag">Tag</Label>
              <select id="tag" name="tag" defaultValue={filters.tag} className={SELECT_CLASS}>
                <option value="">Tous</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" name="archived" value="1" defaultChecked={filters.archived} />
              Archivées
            </label>
          </div>
        </details>
      </form>

      {all.length === 0 ? (
        <EmptyState
          title="Pas encore de question"
          description="Écris la première, copie-les depuis une ressource, ou importe une banque exportée de Moodle (XML)."
          actions={[
            { label: "Écrire une question", href: "/questions/new" },
            { label: "Importer une banque", href: "/questions/import" },
          ]}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          title="Aucune question ne correspond"
          description="Enlève un filtre pour en voir plus."
          actions={[{ label: "Effacer les filtres", href: "/questions" }]}
        />
      ) : (
        <section aria-label="Questions" className="bg-card rounded-xl border p-5">
          <ul className="divide-y">
            {paged.items.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center gap-3 py-3">
                <Link
                  href={`/questions/${q.id}`}
                  className="focus-visible:ring-ring min-w-0 flex-1 rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  <strong className="block">{q.name}</strong>
                  <span className="text-muted-foreground line-clamp-2 block text-sm">
                    {q.statement}
                  </span>
                  <span className="text-muted-foreground block text-sm">
                    {q.category || "Sans catégorie"} · {QUESTION_TYPE_LABELS[q.type]} ·{" "}
                    {Number(q.default_points)} pt{Number(q.default_points) > 1 ? "s" : ""}
                    {q.tags.length ? ` · ${q.tags.join(", ")}` : ""}
                    {q.archived_at ? " · archivée" : ""}
                    {flags.get(q.id)?.undefinedAnswer ? " · réponses à définir" : ""}
                    {(flags.get(q.id)?.duplicateOf ?? 0) > 0 ? " · en double" : ""}
                    {origins.get(q.id)?.length
                      ? ` · ${originLabel((origins.get(q.id) ?? []).map((r) => r.title))}`
                      : ""}
                  </span>
                </Link>
                <Button asChild variant="ghost" size="touch">
                  <Link href={`/questions/${q.id}/edit`}>Modifier</Link>
                </Button>
              </li>
            ))}
          </ul>
          {paged.pages > 1 ? (
            <nav aria-label="Pagination" className="mt-3 flex items-center justify-between gap-2">
              {paged.page > 1 ? (
                <Button asChild variant="outline" size="touch">
                  <Link href={pageHref(paged.page - 1)}>← Précédentes</Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-sm">
                Page {paged.page} sur {paged.pages} ({PAGE_SIZE} par page)
              </span>
              {paged.page < paged.pages ? (
                <Button asChild variant="outline" size="touch">
                  <Link href={pageHref(paged.page + 1)}>Suivantes →</Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-muted-foreground text-sm">
              {shown.length} question{shown.length > 1 ? "s" : ""} affichée
              {shown.length > 1 ? "s" : ""}
              {shown.length < active.length ? ` sur ${active.length}` : ""}.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
