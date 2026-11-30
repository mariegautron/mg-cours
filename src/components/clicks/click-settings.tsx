"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveClickTracking } from "@/app/(app)/settings/actions";
import { REPORT_DAYS, RETENTION_DAYS } from "@/lib/clicks/clicks";
import { RETRY } from "@/lib/messages";

/** Interrupteur du suivi des clics et « Mes actions les plus utilisées ». */
export function ClickSettings({
  enabled,
  top,
}: {
  enabled: boolean;
  /** `null` : le tableau n'a pas pu être lu. */
  top: { action: string; page: string; count: number }[] | null;
}) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const change = (next: boolean) => {
    setOn(next);
    start(async () => {
      try {
        await saveClickTracking(next);
        setMessage(next ? "Mesure des clics activée." : "Mesure des clics coupée.");
        router.refresh();
      } catch {
        setOn(!next);
        setMessage(`Pas enregistré. ${RETRY}`);
      }
    });
  };

  return (
    <section aria-labelledby="clicks" className="space-y-2">
      <h2 id="clicks" className="text-sm font-semibold">
        Mes clics
      </h2>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          role="switch"
          checked={on}
          disabled={pending}
          aria-describedby="clicks-hint"
          onChange={(e) => change(e.target.checked)}
          className="size-5"
        />
        Mesurer mes clics pour améliorer Marelle
      </label>
      <p id="clicks-hint" className="text-muted-foreground text-sm">
        Seulement l’action, la page et l’heure, dans Marelle, effacées après {RETENTION_DAYS} jours.
      </p>
      <p role="status" className="min-h-5 text-sm">
        {message}
      </p>
      <h3 className="text-sm font-semibold">
        Mes actions les plus utilisées ({REPORT_DAYS} jours)
      </h3>
      {top === null ? (
        <p className="text-muted-foreground text-sm">Impossible de lire tes clics. {RETRY}</p>
      ) : top.length === 0 ? (
        <p className="text-muted-foreground text-sm">Rien pour l’instant.</p>
      ) : (
        <table className="w-full max-w-xl text-sm">
          <caption className="sr-only">Actions les plus utilisées, par page</caption>
          <thead>
            <tr className="text-muted-foreground-2 text-left text-xs">
              <th scope="col" className="py-2 pr-3 font-normal">
                Action
              </th>
              <th scope="col" className="py-2 pr-3 font-normal">
                Page
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Clics
              </th>
            </tr>
          </thead>
          <tbody>
            {top.map((row) => (
              <tr key={`${row.action}-${row.page}`} className="border-hairline border-t">
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  {row.action}
                </th>
                <td className="text-muted-foreground py-2 pr-3">{row.page}</td>
                <td className="py-2 text-right tabular-nums">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
