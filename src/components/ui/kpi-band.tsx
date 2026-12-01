import { cn } from "@/lib/utils";

export interface Kpi {
  label: string;
  value: React.ReactNode;
  /** Anneau de 40 px ou Margot, à gauche du chiffre. */
  visual?: React.ReactNode;
}

/**
 * Bande de chiffres : des cases égales dans une seule carte, séparées par un filet. Une liste et
 * non un `<dl>`, qui n'accepte ni l'anneau ni un niveau de plus autour du chiffre et du libellé.
 */
export function KpiBand({
  label,
  items,
  compact = false,
}: {
  label: string;
  items: readonly Kpi[];
  /** Dans une colonne de côté sur très grand écran : deux cases par ligne. */
  compact?: boolean;
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "bg-card grid grid-cols-2 overflow-hidden rounded-xl border lg:grid-cols-4",
        compact && "ultra:grid-cols-2",
      )}
    >
      {items.map((k) => (
        <li
          key={k.label}
          className="-mt-px -ml-px flex items-center gap-3 border-t border-l px-4 py-3"
        >
          {k.visual}
          <div className="min-w-0">
            <p className="title-display text-2xl leading-none tracking-[-0.02em]">{k.value}</p>
            <p className="text-muted-foreground text-[0.8125rem]">{k.label}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
