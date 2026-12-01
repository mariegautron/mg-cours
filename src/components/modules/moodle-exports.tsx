import { DownloadButton } from "@/components/download-button";

/**
 * Exports pour Moodle, envoyés à l'école avec la progression AVANT le module : cours, corrigés des
 * séances et évaluations (sujet, critères, correction type, fichiers joints). Une seule place, sur
 * la page Progression. Les PDF pour Hyperplanning (fin de module, avec les notes) sont sur chaque
 * évaluation.
 */
export function MoodleExports({ moduleId }: { moduleId: string }) {
  return (
    <section aria-labelledby="moodle" className="bg-card space-y-3 rounded-xl border p-4">
      <div>
        <h2 id="moodle" className="text-sm font-semibold">
          À envoyer avec la progression (Moodle)
        </h2>
        <p className="text-muted-foreground text-sm">
          Cours, corrigés et évaluations du module, pour que l’école vérifie le contenu.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <DownloadButton
          href={`/api/modules/${moduleId}/courses`}
          doneLabel="Cours téléchargés (un seul PDF)."
        >
          Cours, un seul PDF
        </DownloadButton>
        <DownloadButton
          href={`/api/modules/${moduleId}/courses?format=zip`}
          kind="zip"
          doneLabel="Cours téléchargés (un PDF par séance)."
        >
          Un PDF par séance (zip)
        </DownloadButton>
        <DownloadButton
          href={`/api/modules/${moduleId}/courses?format=corriges`}
          doneLabel="Corrigés des séances téléchargés (un seul PDF)."
        >
          Corrigés des séances (PDF)
        </DownloadButton>
        <DownloadButton
          href={`/api/modules/${moduleId}/evaluations`}
          kind="zip"
          doneLabel="Évaluations téléchargées (un dossier par évaluation)."
        >
          Évaluations (zip)
        </DownloadButton>
      </div>
    </section>
  );
}
