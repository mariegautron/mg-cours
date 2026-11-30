/**
 * Comparaison simple de textes français, sans aucun service : mots utiles, racine légère, part de
 * mots en commun (Jaccard). Fonctions pures.
 */
const STOP_WORDS = new Set(
  (
    "alors aussi autre autres avec avoir avait bien car ceci cela celle celui ces cette chaque " +
    "comme dans depuis des donc dont elle elles encore entre est etre etait faire fait font ils " +
    "leur leurs lors mais meme memes moins notre nous parce pas pendant peut peuvent plus pour " +
    "pourquoi quand que quel quelle quels qui quoi sans selon ses son sont sous sur tous tout " +
    "toute toutes tres une vers votre vous ainsi afin doit doivent permet permettre cest"
  ).split(" "),
);

/** Minuscules, sans accents ; les apostrophes et la ponctuation séparent les mots. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Tous les mots d'un texte, sans doublon. */
export function wordSet(text: string): Set<string> {
  return new Set(normalizeText(text).split(" ").filter(Boolean));
}

/** Racine légère : retire les terminaisons courantes (pluriels, adverbes, verbes), jamais sous 4 lettres. */
export function stem(word: string): string {
  for (const end of [
    "issements",
    "issement",
    "ements",
    "ement",
    "ations",
    "ation",
    "ateurs",
    "ateur",
    "antes",
    "ante",
    "ants",
    "ant",
    "ees",
    "ent",
    "ee",
    "er",
    "ez",
    "es",
    "e",
    "s",
    "x",
  ]) {
    if (word.endsWith(end) && word.length - end.length >= 4) return word.slice(0, -end.length);
  }
  return word;
}

/** Mots-clés d'un texte : 4 lettres ou plus, sans mots vides, réduits à leur racine. */
export function keywords(text: string): Set<string> {
  return new Set([...wordSet(text)].filter((w) => w.length >= 4 && !STOP_WORDS.has(w)).map(stem));
}

/** Part de mots en commun, de 0 à 1. Deux textes vides ne se ressemblent pas (0). */
export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const w of a) if (b.has(w)) common += 1;
  return common / (a.size + b.size - common);
}

/** Combien de mots-clés de `expected` se retrouvent dans `answer` : un indice, jamais une note. */
export function coverage(expected: string, answer: string): { found: number; total: number } {
  const wanted = keywords(expected);
  const given = keywords(answer);
  return { found: [...wanted].filter((w) => given.has(w)).length, total: wanted.size };
}
