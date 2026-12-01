import { KpiBand } from "@/components/ui/kpi-band";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { StudentSearchInput } from "@/components/students/student-search-input";
import { StudentPhoto } from "@/components/students/student-photo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { listModules } from "@/lib/modules/queries";
import { OBSERVATION_TAG_LABELS } from "@/lib/notebook/notebook";
import { observationSummaries, type ObservationSummary } from "@/lib/notebook/queries";
import { readView } from "@/lib/students/indicators";
import { loadStudentIndicators } from "@/lib/students/indicators-queries";
import { schoolYearLabel } from "@/lib/students/groups";
import { listScholarGroups, listStudentYears, listStudents } from "@/lib/students/queries";
import { promotionToShow } from "@/lib/students/years";
import { moduleLabels } from "@/lib/dashboard/module-labels";

export const metadata: Metadata = { title: "Étudiant·es" };

function IndicatorBadges({ items }: { items: { key: string; label: string }[] }) {
  if (items.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {items.map((i) => (
        <Badge key={i.key} variant={i.key === "appreciation_written" ? "outline" : "secondary"}>
          {i.label}
        </Badge>
      ))}
    </span>
  );
}

export default async function StudentsPage({ searchParams }: PageProps<"/students">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const scholarGroup = typeof sp.scholarGroup === "string" ? sp.scholarGroup : "";
  const moduleId = typeof sp.moduleId === "string" ? sp.moduleId : "";
  const yearParam = typeof sp.year === "string" && sp.year !== "" ? Number(sp.year) : NaN;
  const year = Number.isInteger(yearParam) ? yearParam : undefined;

  const view = readView(sp.view);
  const [students, scholarGroups, modules, years, indicators, notes] = await Promise.all([
    listStudents({ q, scholarGroup, moduleId, year }),
    listScholarGroups(year),
    listModules(),
    listStudentYears(),
    loadStudentIndicators().catch(() => new Map()),
    observationSummaries().catch(() => new Map<string, ObservationSummary>()),
  ]);
  const viewHref = (v: string) => {
    const params = new URLSearchParams();
    for (const [k, val] of Object.entries(sp))
      if (k !== "view" && typeof val === "string" && val) params.set(k, val);
    if (v !== "list") params.set("view", v);
    const qs = params.toString();
    return qs ? `/students?${qs}` : "/students";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Étudiant·es"
        meta={scholarGroup || undefined}
        primary={{
          id: "st-add",
          label: "Ajouter une personne",
          href: "/students/new",
          icon: <Plus aria-hidden />,
        }}
        more={[
          {
            id: "st-imp",
            label: "Importer une liste",
            href: "/students/import",
            icon: <Upload aria-hidden />,
          },
          { id: "st-photos", label: "Photos", href: "/students/photos" },
        ]}
      />

      <KpiBand
        label="Chiffres des étudiant·es affiché·es"
        items={[
          { label: students.length > 1 ? "personnes" : "personne", value: students.length },
          {
            label: "avec une observation",
            value: students.filter((s) => notes.has(s.id)).length,
          },
          {
            label: scholarGroups.length > 1 ? "promotions" : "promotion",
            value: scholarGroups.length,
          },
          { label: years.length > 1 ? "années scolaires" : "année scolaire", value: years.length },
        ]}
      />

      <AutoSubmitForm className="flex flex-wrap items-end gap-3" role="search">
        <div className="space-y-1">
          <Label htmlFor="q">Recherche</Label>
          <StudentSearchInput defaultValue={q} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="year">Année scolaire</Label>
          <select
            id="year"
            name="year"
            defaultValue={year ?? ""}
            className="border-input bg-field h-8 rounded-lg border px-2.5 text-sm"
          >
            <option value="">Toutes</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {schoolYearLabel(y)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="scholarGroup">Promotion</Label>
          <select
            id="scholarGroup"
            name="scholarGroup"
            defaultValue={scholarGroup}
            className="border-input bg-field h-8 rounded-lg border px-2.5 text-sm"
          >
            <option value="">Toutes</option>
            {scholarGroups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="moduleId">Module</Label>
          <select
            id="moduleId"
            name="moduleId"
            defaultValue={moduleId}
            className="border-input bg-field h-8 rounded-lg border px-2.5 text-sm"
          >
            <option value="">Tous</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {moduleLabels(modules).get(m.id) ?? m.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="secondary" size="touch">
          Filtrer
        </Button>
      </AutoSubmitForm>

      <nav aria-label="Affichage de la liste" className="flex gap-2">
        {(
          [
            ["list", "Liste"],
            ["tiles", "Trombinoscope"],
          ] as const
        ).map(([v, label]) => (
          <Link
            key={v}
            href={viewHref(v)}
            aria-current={view === v ? "page" : undefined}
            className={`focus-visible:ring-ring relative inline-flex h-8 items-center rounded-lg border px-3 text-[0.8125rem] font-medium after:absolute after:inset-x-0 after:-inset-y-[6px] after:content-[''] focus-visible:ring-2 focus-visible:outline-none ${view === v ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {students.length === 0 ? (
        <EmptyState
          title="Personne pour l’instant"
          description="Importe la liste de la promotion, puis le trombinoscope pour avoir les photos. Tu peux aussi ajouter une personne à la main."
          actions={[
            { label: "Importer une liste", href: "/students/import" },
            { label: "Importer les photos", href: "/students/photos" },
          ]}
        />
      ) : view === "list" ? (
        <div
          role="region"
          aria-label="Étudiant·es, tableau défilable si besoin"
          tabIndex={0}
          className="bg-card focus-visible:ring-ring overflow-x-auto rounded-xl border focus-visible:ring-2 focus-visible:outline-none"
        >
          <table className="w-full text-sm">
            <caption className="sr-only">Étudiant·es</caption>
            <thead>
              <tr>
                {["Personne", "Promotion", "Observations", "Suivi"].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="text-muted-foreground-2 px-3 py-2 text-left text-xs font-normal"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((s) => {
                const note = notes.get(s.id);
                return (
                  <tr key={s.id} className="border-hairline hover:bg-row-hover border-t">
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      <Link
                        href={`/students/${s.id}`}
                        className="flex min-h-11 items-center gap-3 hover:underline"
                      >
                        <StudentPhoto student={s} size="sm" />
                        {s.first_name} {s.last_name}
                      </Link>
                    </th>
                    <td className="px-3 py-2">{promotionToShow(s.years, year)?.group ?? "–"}</td>
                    <td className="text-muted-foreground px-3 py-2">
                      {note
                        ? `${note.count} · dernière : ${OBSERVATION_TAG_LABELS[note.lastTag].toLowerCase()}`
                        : "aucune"}
                    </td>
                    <td className="px-3 py-2">
                      <IndicatorBadges items={indicators.get(s.id) ?? []} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="wide:grid-cols-5 ultra:grid-cols-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {students.map((s) => (
            <li key={s.id}>
              <Link
                href={`/students/${s.id}`}
                className="hover:bg-accent focus-visible:ring-ring block h-full rounded-lg border p-4 focus-visible:ring-2 focus-visible:outline-none"
              >
                <div className="flex items-center gap-3">
                  <StudentPhoto student={s} size="md" />
                  <div>
                    <h2 className="text-sm font-semibold">
                      {s.first_name} {s.last_name}
                    </h2>
                    {s.email ? <p className="text-muted-foreground text-sm">{s.email}</p> : null}
                  </div>
                </div>
                {(() => {
                  const promo = promotionToShow(s.years, year);
                  return promo ? (
                    <Badge variant="secondary" className="mt-2">
                      {promo.group}
                      {year === undefined ? ` · ${promo.label}` : ""}
                    </Badge>
                  ) : null;
                })()}
                <IndicatorBadges items={indicators.get(s.id) ?? []} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
