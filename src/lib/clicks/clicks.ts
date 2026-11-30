/** Suivi des clics maison : règles partagées. Fonctions pures. */
import { z } from "zod";

import { placeOf } from "@/lib/nav/places";

/** Cookie de préférence ; mesuré par défaut, « off » pour couper. */
export const CLICKS_COOKIE = "click-tracking";

export const RETENTION_DAYS = 180;
export const REPORT_DAYS = 30;

export function clicksEnabled(cookie: string | undefined): boolean {
  return cookie !== "off";
}

/** Clé de la page (« assessments:all », « dashboard:today ») : jamais d'adresse ni d'identifiant. */
export function pageKey(pathname: string): string | null {
  const place = placeOf(pathname);
  if (!place) return null;
  const section = place.moduleEntry ?? place.menu;
  return place.tab ? `${section}:${place.tab}` : section;
}

/** Mêmes règles que les contraintes de la table `ui_event`. */
export const clicksSchema = z
  .array(
    z.object({
      action: z.string().regex(/^[a-z0-9-]{1,64}$/),
      page: z.string().regex(/^[a-z_]{1,32}(:[a-z_]{1,31})?$/),
      at: z.iso.datetime(),
    }),
  )
  .min(1)
  .max(100);

export type Click = z.infer<typeof clicksSchema>[number];

/** Nombre de clics par action et par page, les plus fréquents d'abord. */
export function countClicks(
  rows: readonly Pick<Click, "action" | "page">[],
): { action: string; page: string; count: number }[] {
  const counts = new Map<string, { action: string; page: string; count: number }>();
  for (const { action, page } of rows) {
    const key = `${action} ${page}`;
    const found = counts.get(key);
    if (found) found.count += 1;
    else counts.set(key, { action, page, count: 1 });
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.action.localeCompare(b.action) || a.page.localeCompare(b.page),
  );
}
