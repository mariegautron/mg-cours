export interface Kpi {
  label: string;
  value: React.ReactNode;
  /** Anneau de 40 px ou Margot, à gauche du chiffre. */
  visual?: React.ReactNode;
}

/** Bande de chiffres : des cases égales dans une seule carte, séparées par un filet. */
export function KpiBand({ label, items }: { label: string; items: readonly Kpi[] }) {
  return (
    <dl
      aria-label={label}
      className="bg-card grid grid-cols-2 overflow-hidden rounded-xl border lg:grid-cols-4"
    >
      {items.map((k) => (
        <div
          key={k.label}
          className="-mt-px -ml-px flex items-center gap-3 border-t border-l px-4 py-3"
        >
          {k.visual}
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-muted-foreground text-[0.8125rem]">{k.label}</dt>
            <dd className="title-display text-2xl leading-none tracking-[-0.02em]">{k.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
