import { Button } from "@/components/ui/button";
import { similarLabel, type similarAtSameLevel } from "@/lib/assessments/similar";

type SimilarEntry = ReturnType<typeof similarAtSameLevel>[number];

/** Copies notées au même palier pour un critère : leur commentaire se reprend en un clic. */
export function SimilarCopies({
  label,
  similar,
  onAdopt,
}: {
  /** Nom du critère. */
  label: string;
  similar: readonly SimilarEntry[];
  onAdopt: (entry: SimilarEntry) => void;
}) {
  if (similar.length === 0) return null;
  return (
    <div className="space-y-2 rounded-xl border border-dashed p-3 text-sm">
      <p className="font-semibold">Déjà noté chez les autres</p>
      <ul className="space-y-1.5">
        {similar.map((entry) => (
          <li key={entry.copyId} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">{similarLabel(entry)}</span>
            {entry.comment ? (
              <Button type="button" size="sm" variant="outline" onClick={() => onAdopt(entry)}>
                Même palier et commentaire
                <span className="sr-only">
                  {" "}
                  de {entry.title} pour {label}
                </span>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
