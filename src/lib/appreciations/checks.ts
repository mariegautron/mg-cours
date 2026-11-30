/** Contrôles d'une appréciation, jamais bloquants. Fonctions pures. */
import { jaccard, normalizeText, wordSet } from "@/lib/text-similarity";

/** Mots courants qui s'accordent avec la personne (masculin et féminin, singulier). */
const GENDERED = [
  ["motivé", "motivée"],
  ["impliqué", "impliquée"],
  ["investi", "investie"],
  ["sérieux", "sérieuse"],
  ["attentif", "attentive"],
  ["actif", "active"],
  ["créatif", "créative"],
  ["curieux", "curieuse"],
  ["rigoureux", "rigoureuse"],
  ["courageux", "courageuse"],
  ["consciencieux", "consciencieuse"],
  ["appliqué", "appliquée"],
  ["organisé", "organisée"],
  ["engagé", "engagée"],
  ["concentré", "concentrée"],
  ["réservé", "réservée"],
  ["présent", "présente"],
  ["absent", "absente"],
  ["constant", "constante"],
  ["persévérant", "persévérante"],
  ["prêt", "prête"],
  ["bon", "bonne"],
  ["discret", "discrète"],
  ["régulier", "régulière"],
  ["étudiant", "étudiante"],
  ["content", "contente"],
  ["intéressé", "intéressée"],
] as const;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Mots qui s'accordent avec la personne : seulement après « tu es », « tu étais », « tu as été »…
 * (au plus trois mots entre les deux), pour ne pas signaler « un travail sérieux ».
 */
export function genderedWords(text: string): string[] {
  const words = [...new Set(GENDERED.flat())].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<!\\p{L})(?:tu (?:es|étais|seras|restes|sembles|parais)|tu as (?:bien )?été|te montres|t['’]es montrée?)(?:\\s+[\\p{L}'’]+,?){0,3}?\\s+(${words.map(escape).join("|")})(?![\\p{L}·])`,
    "giu",
  );
  return [...new Set([...text.matchAll(pattern)].map((m) => m[1].toLowerCase()))];
}

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|\n/)
    .map((s) => s.trim())
    // Une phrase de deux ou trois mots (« Continue ainsi. ») se répète forcément.
    .filter((s) => wordSet(s).size >= 4);

/** Phrases identiques ou presque (0,8 de mots en commun) chez d'autres personnes du module. */
export function sharedSentences(
  text: string,
  others: readonly string[],
): { sentence: string; count: number }[] {
  const otherSentences = others.map((t) =>
    sentences(t).map((s) => ({ key: normalizeText(s), words: wordSet(s) })),
  );
  return sentences(text).flatMap((sentence) => {
    const key = normalizeText(sentence);
    const words = wordSet(sentence);
    const count = otherSentences.filter((list) =>
      list.some((o) => o.key === key || jaccard(o.words, words) >= 0.8),
    ).length;
    return count > 0 ? [{ sentence, count }] : [];
  });
}

/** « client » dans un module où le client était simulé. */
export function mentionsClient(text: string): boolean {
  return /(?<!\p{L})client(?:e|s|es|·e)?(?!\p{L})/iu.test(text);
}
