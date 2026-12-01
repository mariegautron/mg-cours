import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";

import Link from "next/link";
import { ModuleDocuments } from "@/components/modules/module-documents";
import { Button } from "@/components/ui/button";
import { getModule, getModuleDocuments } from "@/lib/modules/queries";

export const metadata: Metadata = { title: "Documents du module" };

export default async function ModuleDocumentsPage({
  params,
}: PageProps<"/modules/[id]/documents">) {
  const { id } = await params;
  const [mod, documents] = await Promise.all([getModule(id), getModuleDocuments(id)]);
  if (!mod) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        meta={
          <>
            <strong>{documents.length}</strong> fichier{documents.length > 1 ? "s" : ""} du module
          </>
        }
        primary={{ id: "d-add", label: "Ajouter un fichier", href: "#documents" }}
      />

      <p className="text-muted-foreground text-sm">
        Cours, corrigés et évaluations pour Moodle : page{" "}
        <Link
          href={`/modules/${mod.id}/outline`}
          className="text-primary underline underline-offset-2"
        >
          Progression
        </Link>
        , à envoyer avec elle avant le module. Sujet et corrigé pour Hyperplanning : sur chaque
        évaluation.
      </p>

      <section aria-labelledby="documents">
        <h2 id="documents" className="mb-3 text-sm font-semibold">
          Fichiers du module
        </h2>
        {mod.slides_url ? (
          <p className="mb-3">
            <Button asChild size="sm" variant="secondary">
              <a href={mod.slides_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden />
                Ouvrir les slides (Figma)
                <span className="sr-only"> — s’ouvre dans un nouvel onglet</span>
              </a>
            </Button>
          </p>
        ) : null}
        <ModuleDocuments moduleId={mod.id} documents={documents} />
      </section>
    </div>
  );
}
