"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { reopenModule } from "@/app/(app)/modules/actions";
import type { ModuleListState } from "@/lib/modules/list-state";
import { MoreMenu } from "@/components/ui/page-header";

/**
 * Menu « ⋯ » d'une ligne de module : Facture, et « Rouvrir » pour un module terminé. Terminer
 * se fait sur la page « Terminer le module » (dernière étape d'Où j'en suis) ; supprimer et
 * dupliquer, en bas de « Modifier le module » (doublons D16, D17).
 */
export function ModuleRowActions({
  id,
  name,
  state,
}: {
  id: string;
  name: string;
  state: ModuleListState;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const reopen = () =>
    start(async () => {
      const r = await reopenModule(id);
      if (!r.ok) toast.error(r.error ?? "On n’a pas pu rouvrir le module.");
      else toast.success(`« ${name} » est de nouveau en cours.`);
      router.refresh();
    });

  const done = state === "finished" || state === "archived";
  return (
    <MoreMenu
      compact
      srLabel={`d’actions sur ${name}`}
      items={[
        state === "taught" || done
          ? { id: "m-bill", label: "Facture", href: `/modules/${id}/billing` }
          : null,
        done ? { id: "m-reopen", label: "Rouvrir", disabled: pending, onClick: reopen } : null,
      ]}
    />
  );
}
