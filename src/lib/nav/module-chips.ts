/** Noms courts des modules pour la barre du haut et les listes. Fonctions pures. */

const MAX = 14;

/** Début du nom, coupé à la fin d'un mot. */
function firstWords(name: string, max: number): string {
  if (name.length <= max) return name;
  const cut = name.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 2 ? cut.slice(0, space) : name.slice(0, max)).replace(/[\s–—:·,-]+$/, "");
}

/** Nom court : le nom s'il est court, sinon son sigle (« SCRUM »), sinon ses premiers mots. */
export function shortModuleName(name: string): string {
  const clean = name.trim();
  if (clean.length <= MAX) return clean;
  const acronym = clean.match(/(?<![\p{L}\p{N}])\p{Lu}{4,10}(?![\p{L}\p{N}])/u)?.[0];
  return acronym ?? firstWords(clean, MAX);
}

/**
 * Nom court de chaque module, jamais deux fois le même : en cas d'égalité, les premiers mots du
 * nom, puis l'année (« SCRUM 26-27 »).
 */
export function chipLabels(
  modules: readonly { id: string; name: string; year: string }[],
): Map<string, string> {
  const labels = new Map(modules.map((m) => [m.id, shortModuleName(m.name)]));
  const isTwice = (id: string) =>
    [...labels].some(([other, label]) => other !== id && label === labels.get(id));
  for (const m of modules.filter((x) => isTwice(x.id))) labels.set(m.id, firstWords(m.name, 22));
  for (const m of modules.filter((x) => isTwice(x.id)))
    labels.set(m.id, `${labels.get(m.id)} ${m.year}`);
  return labels;
}

/** Sigle de deux lettres d'un module dans les listes : SCRUM → SC, Fil Rouge → FR, UX design → UX. */
export function moduleSigle(name: string): string {
  const words = shortModuleName(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const first = words[0] ?? "";
  if (first.length === 2 && first === first.toLocaleUpperCase("fr")) return first;
  const letters = words.length > 1 ? `${first.charAt(0)}${words[1].charAt(0)}` : first.slice(0, 2);
  return letters.toLocaleUpperCase("fr");
}
