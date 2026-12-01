import { PageHeader } from "@/components/ui/page-header";
import { Fold } from "@/components/ui/fold";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CustomExpectations } from "@/components/modules/custom-expectations";
import { ExpectationCoverage } from "@/components/modules/expectation-coverage";
import { SplitLongExpectations } from "@/components/modules/split-long-expectations";
import { planExpectationSplits } from "@/lib/modules/expectations";
import { ExpectationsEditor } from "@/components/modules/expectations-editor";
import { splitExpectations } from "@/lib/modules/custom-expectations";
import { createClient } from "@/lib/supabase/server";
import { getModule, getModuleDocuments, getModuleExpectations } from "@/lib/modules/queries";

export const metadata: Metadata = { title: "Attendus de l’école" };

export default async function ExpectationsPage({
  params,
  searchParams,
}: PageProps<"/modules/[id]/expectations">) {
  const { id } = await params;
  const { saved } = await searchParams;
  const [mod, expectations, documents] = await Promise.all([
    getModule(id),
    getModuleExpectations(id),
    getModuleDocuments(id),
  ]);
  if (!mod) notFound();

  const { school, custom } = splitExpectations(expectations);
  const supabase = await createClient();
  const { error: originError } = await supabase
    .from("module_expectation")
    .select("origin")
    .limit(1);
  const doc = documents.find((d) => d.kind === "school_expectations") ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendus"
        meta="Objectifs du module et de chaque unité, et ce qui traite chacun."
        primary={{ id: "x-add", label: "Ajouter un attendu", href: "#modifier-attendus" }}
        more={[
          {
            id: "x-import",
            label: "Ajouter des séances depuis un planning",
            href: `/modules/${mod.id}/schedule`,
          },
        ]}
      />

      {saved ? (
        <p role="status" className="rounded-md border p-3 text-sm">
          Attendus enregistrés. Relie chacun à une séance ou une évaluation dans le tableau
          ci-dessous.
        </p>
      ) : null}

      <SplitLongExpectations moduleId={mod.id} plans={planExpectationSplits(school)} />

      <div className="ultra:grid-cols-2 grid grid-cols-[minmax(0,1fr)] items-start gap-5">
        <section aria-labelledby="couverture" className="bg-card space-y-2 rounded-xl border p-4">
          <h2 id="couverture" className="text-sm font-semibold">
            Couverture : quelles séances et évaluations traitent chaque attendu
          </h2>
          <ExpectationCoverage moduleId={mod.id} />
        </section>

        <Fold
          id="modifier-attendus"
          title="Ajouter ou modifier les attendus"
          hint={`${expectations.length} attendu${expectations.length > 1 ? "s" : ""}`}
        >
          <ExpectationsEditor
            // Remonté quand le découpage change les attendus enregistrés (l'éditeur garde son propre état).
            key={school.map((e) => `${e.id}:${e.label.length}`).join("|")}
            moduleId={mod.id}
            moduleHours={mod.total_hours}
            document={
              doc
                ? {
                    id: doc.id,
                    name: doc.name,
                    readable: doc.mime === "application/pdf" || /\.pdf$/i.test(doc.name),
                  }
                : null
            }
            initial={school.map((e) => ({
              id: e.id,
              kind: e.kind,
              label: e.label,
              hours: e.hours,
              modality: (e.modality as "FFP" | "TDP" | null) ?? null,
            }))}
          />

          <CustomExpectations
            moduleId={mod.id}
            available={!originError}
            items={custom.map((e) => ({ id: e.id, label: e.label }))}
          />
        </Fold>
      </div>
    </div>
  );
}
