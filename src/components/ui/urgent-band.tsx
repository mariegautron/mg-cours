import Link from "next/link";
import { OctagonAlert, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { UrgentAction } from "@/lib/modules/urgency";
import { cn } from "@/lib/utils";

export interface UrgentItem {
  key: string;
  /** `bad` : dépassé ; `warn` : à finir. */
  level: "bad" | "warn";
  text: React.ReactNode;
  detail?: React.ReactNode;
  /** Une alerte sans action n'existe pas : un lien, ou un bouton tout prêt. */
  action: UrgentAction | { id: string; element: React.ReactNode };
}

/** Zone d'alertes d'une page, juste sous `PageHeader` et nulle part ailleurs. */
export function UrgentBand({ items }: { items: readonly UrgentItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul
      aria-label="À traiter en premier"
      className={cn("grid gap-2", items.length > 1 && "ultra:grid-cols-2")}
    >
      {items.map((item) => {
        const bad = item.level === "bad";
        const Icon = bad ? OctagonAlert : TriangleAlert;
        return (
          <li
            key={item.key}
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3.5 py-2 text-sm",
              bad
                ? "border-status-blocking/40 bg-status-blocking/10"
                : "border-status-todo/40 bg-status-todo/10",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "size-4 shrink-0",
                bad ? "text-status-blocking-fg" : "text-status-todo-fg",
              )}
            />
            <p className="min-w-0 flex-1 basis-60">
              <strong>{item.text}</strong>
              {item.detail ? <span className="text-muted-foreground"> {item.detail}</span> : null}
            </p>
            {"href" in item.action ? (
              <Button asChild variant="secondary" data-action={item.action.id}>
                <Link href={item.action.href}>{item.action.label}</Link>
              </Button>
            ) : (
              <span data-action={item.action.id}>{item.action.element}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
