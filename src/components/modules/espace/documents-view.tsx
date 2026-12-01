import { documentKind, listDocuments, type EspaceListedDocument } from "@/lib/modules/espace";
import { formatSize } from "@/lib/storage/files";
import { Empty, type EspaceData, tile } from "@/components/modules/espace/shared";

/** Tous les fichiers à télécharger au même endroit, les modèles à remplir en premier. */
export function DocumentsView({ data }: { data: EspaceData }) {
  const docs = listDocuments(data.espace);
  if (docs.length === 0)
    return <Empty title="Documents" text="Aucun document à télécharger pour le moment." />;
  const groups: { id: string; title: string; items: EspaceListedDocument[] }[] = [
    { id: "docs-modeles", title: "Modèles à remplir", items: docs.filter((d) => d.template) },
    { id: "docs-autres", title: "Autres documents", items: docs.filter((d) => !d.template) },
  ];
  return (
    <div className="max-w-3xl space-y-8">
      <h1>Documents</h1>
      {groups
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <section key={g.id} aria-labelledby={g.id} className="space-y-3">
            <h2 id={g.id} className="text-sm font-semibold">
              {g.title}
            </h2>
            <ul className="space-y-3">
              {g.items.map((d) => (
                <li key={d.href}>
                  <a href={`${data.base}/${d.href}`} className={tile}>
                    <span className="block font-semibold">
                      Télécharger {d.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ")} (
                      {documentKind(d.name)}, {formatSize(d.size)})
                    </span>
                    <span className="text-muted-foreground mt-1 block text-sm">{d.from}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
