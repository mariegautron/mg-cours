import { formatDuration } from "@/lib/modules/course-duration";
import type { hoursPlan } from "@/lib/modules/session-plan";
import { cn } from "@/lib/utils";

/** Heures du module : un bloc par séance, large comme sa durée, et le reste du volume laissé vide. */
export function HoursBar({
  plan,
  totalHours,
}: {
  plan: ReturnType<typeof hoursPlan>;
  totalHours: number;
}) {
  return (
    <section aria-labelledby="hours" className="bg-card space-y-2 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="hours" className="text-sm font-semibold">
          Heures du module
        </h2>
        <p className="text-muted-foreground text-[0.8125rem]">
          {formatDuration(plan.planned)} sur {totalHours} h
          {plan.extra > 0 ? ` · ${formatDuration(plan.extra)} de trop` : ""}
        </p>
      </div>
      <ol className="flex h-8 overflow-hidden rounded-lg border text-xs">
        {plan.blocks.map((b) => (
          <li
            key={b.id}
            style={{ flexGrow: b.hours }}
            title={`Séance ${b.number} : ${formatDuration(b.hours)}${b.done ? ", faite" : ""}`}
            className={cn(
              "flex min-w-0 basis-0 items-center justify-center border-r px-1 last:border-r-0",
              b.done ? "bg-status-ready/20" : "bg-primary/15",
            )}
          >
            <span className="truncate">
              S{b.number} · {formatDuration(b.hours)}
              {b.done ? <span className="sr-only">, faite</span> : null}
            </span>
          </li>
        ))}
        {/* Heures sans séance dans l'appli (autonomie comprise) : un espace vide, sans alerte. */}
        {plan.rest > 0 ? (
          <li aria-hidden style={{ flexGrow: plan.rest }} className="min-w-0 basis-0" />
        ) : null}
      </ol>
    </section>
  );
}
