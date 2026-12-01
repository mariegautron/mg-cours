import { PageHeader } from "@/components/ui/page-header";
import { MainSideLayout } from "@/components/ui/layouts";
import { UrgentBand } from "@/components/ui/urgent-band";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";
import { StudentPhoto } from "@/components/students/student-photo";
import { OpenInWindowButton } from "@/components/present/open-in-window-button";
import { getModule } from "@/lib/modules/queries";
import { listModuleGroups } from "@/lib/students/queries";
import { listEnrollments } from "@/lib/students/enrollment";
import { ModuleRoster, type RosterRow } from "@/components/students/module-roster";

export const metadata: Metadata = { title: "Étudiant·es du module" };

export default async function ModuleGroupsPage({ params }: PageProps<"/modules/[id]/groups">) {
  const { id } = await params;
  const [mod, groups, enrolled] = await Promise.all([
    getModule(id),
    listModuleGroups(id),
    listEnrollments(id),
  ]);
  if (!mod) notFound();
  const leftIds = new Set(enrolled.rows.filter((e) => e.leftAt).map((e) => e.studentId));
  // Inscrit·es (avec ou sans groupe) : noms des fiches qui ne sont dans aucun groupe.
  const memberById = new Map(groups.flatMap((g) => g.members).map((m) => [m.id, m]));
  const outside = enrolled.rows.map((e) => e.studentId).filter((sid) => !memberById.has(sid));
  const { data: outsideRows } = outside.length
    ? await (
        await createClient()
      )
        .from("student")
        .select("id, first_name, last_name")
        .in("id", outside)
    : { data: [] };
  const nameOf = new Map([
    ...[...memberById.values()].map((m) => [m.id, `${m.first_name} ${m.last_name}`] as const),
    ...(outsideRows ?? []).map((m) => [m.id, `${m.first_name} ${m.last_name}`] as const),
  ]);
  const roster: RosterRow[] = enrolled.rows
    .map((e) => ({
      id: e.studentId,
      name: nameOf.get(e.studentId) ?? "Fiche supprimée",
      groups: groups.filter((g) => g.members.some((m) => m.id === e.studentId)).map((g) => g.name),
      leftAt: e.leftAt,
    }))
    .sort((a, b) => Number(!!a.leftAt) - Number(!!b.leftAt) || a.name.localeCompare(b.name, "fr"));
  const noGroup = roster.filter((r) => !r.leftAt && r.groups.length === 0);
  const importAction = {
    id: "g-add",
    label: "Ajouter les étudiant·es",
    href: `/modules/${id}/groups/import`,
  };
  const makeGroups = {
    id: "g-make",
    label: "Faire les groupes",
    href: `/modules/${id}/groups/wizard`,
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Étudiant·es et groupes"
        meta={
          <>
            <strong>{roster.filter((r) => !r.leftAt).length}</strong> étudiant·es ·{" "}
            <strong>{groups.length}</strong> groupe{groups.length > 1 ? "s" : ""}
          </>
        }
        primary={
          roster.length === 0
            ? { ...importAction, id: "g-make" }
            : groups.length === 0
              ? makeGroups
              : null
        }
        secondary={[
          roster.length === 0 ? null : importAction,
          groups.length > 0
            ? {
                id: "g-proj",
                element: (
                  <OpenInWindowButton href={`/present/modules/${id}/groups`} variant="secondary">
                    Projeter la liste
                  </OpenInWindowButton>
                ),
              }
            : null,
        ]}
        more={[
          groups.length > 0 ? makeGroups : null,
          { id: "g-photos", label: "Photos", href: "/students/photos" },
        ]}
      />
      <UrgentBand
        items={[
          ...(noGroup.length > 0 && groups.length > 0
            ? [
                {
                  key: "no-group",
                  level: "warn" as const,
                  text: `${noGroup.length} personne${noGroup.length > 1 ? "s" : ""} sans groupe`,
                  detail: noGroup.map((r) => r.name).join(", "),
                  action: { id: "g-nogroup", label: "Faire les groupes", href: makeGroups.href },
                },
              ]
            : []),
          ...groups.flatMap((g) => {
            const gone = g.members.filter((m) => leftIds.has(m.id));
            return gone.length > 0
              ? [
                  {
                    key: `gone-${g.id}`,
                    level: "warn" as const,
                    text: `${g.name} : ${gone.length} personne${gone.length > 1 ? "s parties" : " partie"} encore dans le groupe`,
                    detail: gone.map((m) => `${m.first_name} ${m.last_name}`).join(", "),
                    action: {
                      id: "g-gone",
                      label: "Voir le groupe",
                      href: `/modules/${id}/groups/${g.id}`,
                    },
                  },
                ]
              : [];
          }),
        ]}
      />
      <MainSideLayout side={<ModuleRoster moduleId={id} rows={roster} />}>
        <section aria-labelledby="groups">
          <h2 id="groups" className="sr-only">
            Groupes
          </h2>
          {groups.length === 0 ? (
            <EmptyState
              compact
              title="Pas encore de groupes"
              description="Crée un groupe (TP, TD, projet) pour y rattacher les étudiant·es et saisir les notes. Il faut des étudiant·es dans le module pour former des groupes."
              actions={[
                { label: "Faire les groupes", href: `/modules/${mod.id}/groups/wizard` },
                { label: "Ajouter les étudiant·es", href: `/modules/${mod.id}/groups/import` },
              ]}
            />
          ) : (
            <ul className="wide:grid-cols-4 ultra:grid-cols-5 grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/modules/${mod.id}/groups/${g.id}`}
                    className="hover:bg-accent focus-visible:ring-ring block rounded-lg border p-3 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <p className="font-medium">{g.name}</p>
                    {(() => {
                      // Les personnes parties ne comptent plus ; elles restent visibles, grisées.
                      const active = g.members.filter((m) => !leftIds.has(m.id)).length;
                      const gone = g.members.length - active;
                      return (
                        <p className="text-muted-foreground text-sm">
                          {active} étudiant·e{active > 1 ? "s" : ""}
                          {gone ? ` · ${gone} parti·e${gone > 1 ? "s" : ""}` : ""}
                        </p>
                      );
                    })()}
                    {g.members.length > 0 ? (
                      <span className="mt-2 flex flex-wrap gap-1" aria-hidden>
                        {g.members.slice(0, 8).map((m) => (
                          <span
                            key={m.id}
                            className={leftIds.has(m.id) ? "opacity-40 grayscale" : ""}
                          >
                            <StudentPhoto student={m} size="sm" />
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </MainSideLayout>
    </div>
  );
}
