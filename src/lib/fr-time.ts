/**
 * Dates et heures à la française, toujours à l'heure de Paris : le serveur tourne en UTC. Une date
 * seule (« 2026-11-09 ») vaut minuit UTC, donc le même jour à Paris.
 */
const PARIS = "Europe/Paris";

/**
 * Heure à la française, « 9 h 05 » : heure sans zéro, espaces insécables autour du « h »
 * (pas de coupure de ligne).
 */
export function frTime(when: Date | string | number = new Date()): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: PARIS,
  }).formatToParts(new Date(when));
  const h = parts.find((p) => p.type === "hour")?.value ?? "";
  const m = parts.find((p) => p.type === "minute")?.value ?? "";
  return `${Number(h)} h ${m}`;
}

/** Date, « 09/11/2026 » par défaut. */
export function frDate(
  when: Date | string | number,
  options: Omit<Intl.DateTimeFormatOptions, "timeZone"> = {},
): string {
  return new Date(when).toLocaleDateString("fr-FR", { ...options, timeZone: PARIS });
}

/** Décalage de Paris à un instant donné, en millisecondes, heure d'été comprise. */
function parisOffset(at: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PARIS,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - at;
}

/**
 * Date et heure lues à Paris → instant. `null` si elles sont mal écrites. Le décalage est lu deux
 * fois, pour rester juste autour d'un changement d'heure.
 */
export function parisInstant(date: string, hours: number, minutes: number): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const asUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hours, minutes);
  if (Number.isNaN(asUtc)) return null;
  const first = asUtc - parisOffset(asUtc);
  return new Date(asUtc - parisOffset(first));
}
