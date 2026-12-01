/** État de l'enregistrement automatique, toujours visible sous la copie. */
export function SaveStatus({
  online,
  dirty,
  pending,
  failed,
  ready,
  savedAt,
  onRetry,
}: {
  online: boolean;
  dirty: boolean;
  pending: boolean;
  failed: boolean;
  /** La copie contient assez d'informations pour être enregistrée. */
  ready: boolean;
  savedAt: string | null;
  onRetry: () => void;
}) {
  return (
    <span role="status" className="text-sm">
      {!online && dirty ? (
        <span className="border-status-blocking bg-muted text-coral rounded-full border px-3 py-1 text-xs font-bold">
          Hors connexion · 1 copie en attente
        </span>
      ) : pending ? (
        <span className="border-status-published bg-muted text-sky inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold">
          <span
            aria-hidden
            className="size-3 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
          />
          Enregistrement…
        </span>
      ) : dirty && failed ? (
        <span className="border-status-todo bg-muted text-sun inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold">
          ! Pas enregistré
          <button
            type="button"
            className="focus-visible:ring-ring/50 min-h-6 rounded underline underline-offset-2 focus-visible:ring-3"
            onClick={onRetry}
          >
            Réessayer
          </button>
        </span>
      ) : dirty && !ready ? (
        // Sans grille, rien ne part tant qu'il n'y a pas de note : on le dit (plus de bouton Enregistrer).
        <span className="border-status-todo bg-muted text-sun rounded-full border px-3 py-1 text-xs font-bold">
          Note manquante : rien n’est enregistré
        </span>
      ) : dirty ? (
        <span className="border-status-todo bg-muted text-sun rounded-full border px-3 py-1 text-xs font-bold">
          Modifications non enregistrées
        </span>
      ) : savedAt ? (
        <span className="border-status-ready bg-muted text-mint rounded-full border px-3 py-1 text-xs font-bold">
          Enregistré à {savedAt}
        </span>
      ) : null}
    </span>
  );
}
