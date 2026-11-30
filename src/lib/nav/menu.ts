import { GLOBAL_ENTRIES, placeOf, type GlobalEntry, type GlobalKey } from "@/lib/nav/places";

/** Entrées du menu : celles de la table de navigation unique. */
export type MenuKey = GlobalKey;
export type MenuEntry = GlobalEntry;
export const MENU_ENTRIES: readonly MenuEntry[] = GLOBAL_ENTRIES;

/** Entrées de la barre du bas : quatre directes + « Plus » ; le reste est dans le tiroir. */
export const BOTTOM_COUNT = 4;

/** Quatre entrées directes ; `drawer` reçoit les autres (rien n'est inaccessible). */
export function bottomEntries(): { main: MenuEntry[]; drawer: MenuEntry[] } {
  return { main: MENU_ENTRIES.slice(0, BOTTOM_COUNT), drawer: MENU_ENTRIES.slice(BOTTOM_COUNT) };
}

/** Entrée courante, lue dans la table (une grille allume Bibliothèque, /assessments Aujourd'hui). */
export function activeEntry(pathname: string): MenuKey | null {
  return placeOf(pathname)?.menu ?? null;
}
