/**
 * Brouillon d'appréciation (aucun service externe, rien ne sort de l'appli) : deux ou trois phrases
 * au « tu » — un comportement, un point fort, un axe de progrès. Fonctions pures.
 *
 * Le texte des observations n'entre jamais dans le brouillon : leurs étiquettes servent seulement à
 * choisir un thème. Seuls les souvenirs que Marie écrit pour ce brouillon sont repris.
 */
import type { ObservationTag } from "@/lib/notebook/notebook";

import { hasHole } from "./appreciation";
import {
  AXIS_CRITERION,
  AXIS_DIFFICULTY,
  AXIS_VOICE,
  BEHAVIOUR,
  ENCOURAGEMENT,
  STRENGTH_ASSESSMENT,
  STRENGTH_CRITERION,
  type BehaviourTheme,
} from "./phrases";

export type Part = "strength" | "axis" | "encouragement";

export const PARTS: Part[] = ["strength", "axis", "encouragement"];

export const PART_LABELS: Record<Part, string> = {
  strength: "Point fort",
  axis: "Axe de progrès",
  encouragement: "Encouragement",
};

/** Formulations de Marie, par partie : elles passent avant celles de l'appli. */
export type CustomPhrases = Partial<Record<Part, string[]>>;

export interface DraftCriterion {
  label: string;
  points: number;
  max: number;
}

export interface DraftInput {
  /** Fait varier de façon stable le point de départ dans les formulations. */
  seed: string;
  /** 0 pour la première proposition, puis 1, 2… pour « Une autre proposition ». */
  variant: number;
  ownTags: readonly ObservationTag[];
  groupTags: readonly ObservationTag[];
  /** Une observation a été saisie pendant l'oral. */
  hasOral: boolean;
  /** « Tes souvenirs en vrac ». */
  memories: string;
  firstName: string;
  criteria: readonly DraftCriterion[];
  /** Notes sur 20 par évaluation. */
  notes: readonly { title: string; value: number }[];
  /** Longueur maximale de l'école. */
  max: number;
}

function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Première formulation du pool (à partir du point de départ) qu'aucune autre appréciation n'emploie. */
export function choosePhrase(
  pool: readonly string[],
  start: number,
  others: readonly string[],
): string {
  const rotated = pool.map((_, i) => pool[(start + i) % pool.length]);
  return rotated.find((p) => !others.some((t) => t.includes(p))) ?? rotated[0];
}

const IRREGULAR: Record<string, string> = {
  a: "as",
  est: "es",
  va: "vas",
  sait: "sais",
  fait: "fais",
  dit: "dis",
  prend: "prends",
  comprend: "comprends",
  apprend: "apprends",
  répond: "réponds",
  tient: "tiens",
  vient: "viens",
  reste: "restes",
  peut: "peux",
  veut: "veux",
  doit: "dois",
  met: "mets",
  suit: "suis",
  écrit: "écris",
  réussit: "réussis",
  avait: "avais",
  était: "étais",
};

/**
 * Première phrase des souvenirs, nettoyée, et mise au « tu » quand c'est simple : sujet au début
 * (il, elle, iel ou le prénom) suivi d'un verbe connu. Sinon la phrase est gardée telle quelle.
 */
export function memorySentence(memories: string, firstName: string): string | null {
  const first = memories
    .replace(/^[\s\-–•*]+/, "")
    .split(/\n|(?<=[.!?])\s/)[0]
    ?.replace(/\s+/g, " ")
    .trim();
  if (!first) return null;
  const name = firstName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const subject = new RegExp(
    `^(?:il|elle|iel${name ? `|${name}` : ""})\\s+(ne\\s+|n['’]|se\\s+|s['’])?(\\p{L}+)(?=[\\s.,;!?]|$)`,
    "iu",
  );
  const found = first.match(subject);
  let out = first;
  if (found) {
    const verb = found[2].toLowerCase();
    const second = IRREGULAR[verb] ?? (verb.endsWith("e") ? `${verb}s` : null);
    if (second) {
      const before = (found[1] ?? "")
        .toLowerCase()
        .replace(/^se\b/, "te")
        .replace(/^s(?=['’])/, "t");
      const rest = first
        .slice(found[0].length)
        .replace(/(?<!\p{L})son(?!\p{L})/gu, "ton")
        .replace(/(?<!\p{L})sa(?!\p{L})/gu, "ta")
        .replace(/(?<!\p{L})ses(?!\p{L})/gu, "tes");
      out = `Tu ${before}${second}${rest}`;
    }
  }
  out = out.charAt(0).toUpperCase() + out.slice(1);
  return /[.!?]$/.test(out) ? out : `${out}.`;
}

/** Comportement mis en avant, d'après les étiquettes (celles de la personne avant celles du groupe). */
export function behaviourTheme(
  input: Pick<DraftInput, "ownTags" | "groupTags" | "hasOral">,
): BehaviourTheme {
  const count = (tag: ObservationTag) => input.ownTags.filter((t) => t === tag).length;
  const participation = count("participation");
  const question = count("relevant_question");
  if (participation || question) return question > participation ? "question" : "participation";
  if (count("difficulty")) return "difficulty";
  if (input.hasOral) return "oral";
  return input.groupTags.some((t) => t !== "absent_late") ? "group" : "generic";
}

/** Brouillon en 2 ou 3 phrases, dans la limite de l'école. */
export function buildDraft(
  input: DraftInput,
  others: readonly string[],
  custom: CustomPhrases = {},
): string {
  const start = hash(input.seed) + input.variant;
  const usable = (part: Part) => (custom[part] ?? []).filter((p) => !hasHole(p));
  const pick = (pool: readonly string[], x = "") =>
    choosePhrase(
      pool.map((p) => p.replace("{x}", () => x)),
      start,
      others,
    );
  // Les formulations de Marie d'abord, puis celles de l'appli.
  const pickOwn = (part: Part, pool: readonly string[]) => {
    const mine = usable(part);
    const free = mine.filter((p) => !others.some((t) => t.includes(p)));
    return input.variant < free.length ? free[input.variant] : pick(pool);
  };

  const ranked = input.criteria
    .filter((c) => c.max > 0)
    .sort((a, b) => b.points / b.max - a.points / a.max);
  const best = ranked[0];
  const weakest = ranked[ranked.length - 1];
  const bestNote = [...input.notes].sort((a, b) => b.value - a.value)[0];

  const behaviour = pickOwn("strength", BEHAVIOUR[behaviourTheme(input)]);
  const strength =
    memorySentence(input.memories, input.firstName) ??
    // Un critère réussi à moins de la moitié n'est pas un point fort.
    (best && best.points / best.max >= 0.5
      ? pick(STRENGTH_CRITERION, best.label)
      : bestNote && bestNote.value >= 10
        ? pick(STRENGTH_ASSESSMENT, bestNote.title)
        : pickOwn("encouragement", ENCOURAGEMENT));
  const axis =
    weakest && weakest !== best && weakest.points < weakest.max
      ? pick(AXIS_CRITERION, weakest.label)
      : input.ownTags.includes("difficulty")
        ? pick(AXIS_DIFFICULTY)
        : pickOwn("axis", AXIS_VOICE);

  // Trop long : le plus précis reste (point fort et axe), la phrase générale saute en premier.
  const versions = [[behaviour, strength, axis], [strength, axis], [strength]];
  const fitting = versions.find((v) => v.join(" ").length <= input.max);
  return (fitting ?? [strength, axis]).join(" ");
}

/** Formulations de l'appli, montrées en lecture sous celles de Marie. */
export function appPhrasesPreview(): Record<Part, string[]> {
  const shown = (list: readonly string[]) => list.map((p) => p.replace("{x}", "…"));
  return {
    strength: Object.values(BEHAVIOUR).flat(),
    axis: shown([...AXIS_CRITERION, ...AXIS_DIFFICULTY, ...AXIS_VOICE]),
    encouragement: shown([...STRENGTH_CRITERION, ...STRENGTH_ASSESSMENT, ...ENCOURAGEMENT]),
  };
}
