import { KpiBand } from "@/components/ui/kpi-band";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";

import { FinishedNotice } from "@/components/modules/finished-notice";

import { EmptyState } from "@/components/empty-state";
import { Pill } from "@/components/dashboard/pill";
import { ModuleRowActions } from "@/components/modules/module-row-actions";
import { listCourseProgress } from "@/lib/dashboard/overview-queries";
import { getModuleJourney } from "@/lib/modules/journey-queries";
import {
  FILTERS,
  filterCounts,
  inFilter,
  metaLine,
  moduleListState,
  parseListFilter,
  schoolYearOf,
  statePill,
  type ListFilter,
} from "@/lib/modules/list-state";
import { listModules } from "@/lib/modules/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Modules" };

const CHIP =
  // Filtres compacts (32 px, retour d'Arnaud) ; la zone cliquable reste de 44 px.
  "focus-visible:ring-ring relative inline-flex h-8 items-center rounded-lg border px-3 text-[0.8125rem] font-medium whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-[6px] after:content-[''] focus-visible:ring-2 focus-visible:outline-none";

const EMPTY: Record<ListFilter, { title: string; description: string }> = {
  running: {
    title: "Aucun module en cours",
    description:
      "Un module commence dès que sa première séance est faite. Prépare le suivant ou crée-en un.",
  },
  to_prepare: {
    title: "Rien à préparer",
    description: "Tous tes modules ont déjà commencé. Crée un module pour la prochaine rentrée.",
  },
  finished: {
    title: "Aucun module terminé",
    description:
      "« Terminer le module » (dernière étape d’Où j’en suis) l’archive ici, sans rien effacer. Tu peux le rouvrir.",
  },
};

export default async function ModulesPage({ searchParams }: PageProps<"/modules">) {
  const sp = await searchParams;
  // Retour de « Terminer le module » : message avec « Annuler » pendant 8 s.
  const finishedId = typeof sp.termine === "string" ? sp.termine : null;
  const finishedToken = typeof sp.t === "string" ? sp.t : null;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  // Anciennes URL : ?filter=archived → Terminés ; ?filter=all → En cours.
  const rawFilter = str("filter");
  const filter = parseListFilter(rawFilter === "all" ? "running" : rawFilter);
  const schoolId = str("school");
  const year = str("year");
  const deleted = str("deleted");

  const [all, progress] = await Promise.all([
    listModules({ includeArchived: true }),
    listCourseProgress(),
  ]);
  const finishedName = finishedId ? (all.find((m) => m.id === finishedId)?.name ?? null) : null;
  const rows = all.map((m) => {
    const courses = progress.get(m.id) ?? { done: 0, total: 0 };
    return { m, courses, state: moduleListState({ ...m, courses }) };
  });

  const schools = [
    ...new Map(all.filter((m) => m.school).map((m) => [m.school!.id, m.school!.name])).entries(),
  ];
  const years = [...new Set(all.map((m) => schoolYearOf(m.year)))].sort().reverse();
  const scoped = rows.filter(
    (r) => (!schoolId || r.m.school_id === schoolId) && (!year || schoolYearOf(r.m.year) === year),
  );
  const counts = filterCounts(scoped.map((r) => r.state));
  // Vue par défaut (sans filtre dans l'adresse) : les modules en cours ET à préparer, pour qu'un
  // module tout juste créé soit visible tout de suite (lot 5, point 25).
  const shown = scoped.filter(
    (r) => inFilter(r.state, filter) || (!rawFilter && r.state === "to_prepare"),
  );

  // « Prochaine étape » : le parcours du module (non rangé).
  const journeys = new Map(
    await Promise.all(
      shown
        .filter((r) => r.state !== "archived")
        .map(async (r) => [r.m.id, (await getModuleJourney(r.m.id))?.badge ?? null] as const),
    ),
  );

  const href = (f: ListFilter, extra: { school?: string; year?: string } = {}) => {
    const params = new URLSearchParams();
    // « En cours » a son adresse propre ; /modules sans filtre = en cours ET à préparer.
    params.set("filter", f);
    const s = extra.school ?? schoolId;
    const y = extra.year ?? year;
    if (s) params.set("school", s);
    if (y) params.set("year", y);
    const qs = params.toString();
    return qs ? `/modules?${qs}` : "/modules";
  };

  const byYear =
    !year && years.length > 1
      ? years
          .map((y) => ({ year: y, rows: shown.filter((r) => schoolYearOf(r.m.year) === y) }))
          .filter((g) => g.rows.length > 0)
      : null;

  const list = (rows: typeof shown, Heading: "h2" | "h3") => (
    <ul>
      {rows.map(({ m, courses, state }) => {
        const pill = statePill(state, courses);
        const next = journeys.get(m.id);
        return (
          <li
            key={m.id}
            className="flex min-h-[84px] flex-wrap items-center gap-3 border-t py-3 first:border-t-0"
          >
            <Link
              href={`/modules/${m.id}`}
              className="focus-visible:ring-ring min-w-0 flex-1 basis-64 rounded-md focus-visible:ring-2 focus-visible:outline-none"
            >
              <Heading className="text-[1.05rem] font-bold">{m.name}</Heading>
              <p className="text-muted-foreground text-sm">
                {metaLine({
                  year: m.year,
                  ycode: m.ycode,
                  schoolName: m.school?.name ?? null,
                  level: m.level,
                  totalHours: m.total_hours,
                  firstSessionDate: m.first_session_date,
                  state,
                })}
              </p>
              {state === "archived" ? (
                <p className="mt-0.5 text-sm">
                  Archivé le {new Date(m.archived_at!).toLocaleDateString("fr-FR")}
                </p>
              ) : next ? (
                <p className="mt-0.5 text-sm">{next}</p>
              ) : null}
            </Link>
            <Pill tone={pill.tone}>{pill.label}</Pill>
            <ModuleRowActions id={m.id} name={m.name} state={state} />
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-4">
      {finishedId && finishedToken ? (
        <FinishedNotice
          id={finishedId}
          name={finishedName ?? "Le module"}
          token={finishedToken}
          archivedInstead={sp.a === "1"}
        />
      ) : null}
      <PageHeader
        title="Tous les modules"
        primary={{ id: "m-create", label: "Créer un module", href: "/modules/new" }}
      />

      <KpiBand
        label="Chiffres des modules"
        items={[
          { label: "en cours", value: counts.running },
          { label: "à préparer", value: counts.to_prepare },
          { label: counts.finished > 1 ? "terminés" : "terminé", value: counts.finished },
          {
            label: "séances faites (modules affichés)",
            value: `${shown.reduce((n, r) => n + r.courses.done, 0)} / ${shown.reduce((n, r) => n + r.courses.total, 0)}`,
          },
        ]}
      />

      <nav aria-label="Filtrer les modules" className="flex flex-wrap items-center gap-2.5">
        <Link
          href={
            schoolId || year
              ? `/modules?${new URLSearchParams({ ...(schoolId ? { school: schoolId } : {}), ...(year ? { year } : {}) })}`
              : "/modules"
          }
          aria-current={!rawFilter ? "page" : undefined}
          className={cn(
            CHIP,
            !rawFilter
              ? "border-btn-border bg-sidebar-accent text-foreground"
              : "text-muted-foreground hover:text-foreground border-transparent",
          )}
        >
          En cours et à préparer · {counts.running + counts.to_prepare}
        </Link>
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={href(f.key)}
            aria-current={rawFilter && filter === f.key ? "page" : undefined}
            className={cn(
              CHIP,
              rawFilter && filter === f.key
                ? "border-btn-border bg-sidebar-accent text-foreground"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {f.label} · {counts[f.key]}
          </Link>
        ))}
        <form action="/modules" className="flex flex-wrap items-center gap-2.5">
          {rawFilter ? <input type="hidden" name="filter" value={filter} /> : null}
          <label className="sr-only" htmlFor="school">
            École
          </label>
          <select
            id="school"
            name="school"
            defaultValue={schoolId}
            className={cn(CHIP, "bg-card")}
            aria-label="École"
          >
            <option value="">Toutes les écoles</option>
            {schools.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="year">
            Année scolaire
          </label>
          <select
            id="year"
            name="year"
            defaultValue={year}
            className={cn(CHIP, "bg-card")}
            aria-label="Année scolaire"
          >
            <option value="">Toutes les années</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className={cn(CHIP, "text-muted-foreground hover:text-foreground border-transparent")}
          >
            Filtrer
          </button>
        </form>
      </nav>

      <p role="status" className={deleted ? "text-success text-sm font-semibold" : "sr-only"}>
        {deleted ? `Module « ${deleted} » supprimé.` : ""}
      </p>

      {all.length === 0 ? (
        <EmptyState
          title="Aucun module"
          description="Un module regroupe les séances, les évaluations et la facture d’un cours."
          actions={[{ label: "Créer un module", href: "/modules/new" }]}
        />
      ) : scoped.length === 0 ? (
        <EmptyState
          title="Aucun module ne correspond"
          description="Enlève un filtre pour en voir plus."
          actions={[{ label: "Effacer les filtres", href: "/modules" }]}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          title={EMPTY[filter].title}
          description={EMPTY[filter].description}
          actions={[{ label: "Créer un module", href: "/modules/new" }]}
        />
      ) : (
        <div className="space-y-6">
          {byYear ? (
            byYear.map((g) => (
              <section
                key={g.year}
                aria-labelledby={`year-${g.year}`}
                className="bg-card rounded-xl border px-5 shadow-sm"
              >
                <h2 id={`year-${g.year}`} className="pt-4 text-sm font-semibold">
                  {g.year}
                </h2>
                {list(g.rows, "h3")}
              </section>
            ))
          ) : (
            <section
              aria-label="Liste des modules"
              className="bg-card rounded-xl border px-5 shadow-sm"
            >
              {list(shown, "h2")}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
