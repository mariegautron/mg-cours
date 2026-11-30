import { moduleSigle } from "@/lib/nav/module-chips";
import { PHASES, type ModulePhase } from "@/lib/modules/phases";
import { cn } from "@/lib/utils";

/** Sigle de deux lettres d'un module dans une liste ; le nom complet est lu et au survol. */
export function ModuleTag({ name }: { name: string }) {
  return (
    <span
      title={name}
      className="bg-sidebar-accent text-muted-foreground font-heading inline-grid h-5 w-6.5 shrink-0 place-items-center rounded-[5px] text-[0.6875rem] font-bold"
    >
      <span aria-hidden>{moduleSigle(name)}</span>
      <span className="sr-only">{name} : </span>
    </span>
  );
}

/** Trois cases de marelle : Préparer, Enseigner, Clôturer (faite, en cours, à venir). */
export function PhaseBoxes({ current, closed }: { current: ModulePhase; closed: boolean }) {
  const at = PHASES.findIndex((p) => p.key === current);
  const text = closed ? "Module clôturé" : `Phase en cours : ${PHASES[at]?.label ?? ""}`;
  return (
    <span title={text} className="flex shrink-0 gap-[3px]">
      <span className="sr-only">{text}</span>
      {PHASES.map((p, i) => (
        <span
          key={p.key}
          aria-hidden
          className={cn(
            "size-4 rounded-[4px] border-[1.5px]",
            closed || i < at
              ? "bg-status-ready border-status-ready"
              : i === at
                ? "bg-primary border-primary"
                : "border-btn-border",
          )}
        />
      ))}
    </span>
  );
}
