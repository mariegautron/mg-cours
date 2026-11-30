/**
 * Formulations de l'appli pour les brouillons d'appréciation : au « tu », centrées sur ce que la
 * personne fait, et toutes épicènes (aucun mot qui s'accorde avec la personne).
 */
export type BehaviourTheme =
  "participation" | "question" | "difficulty" | "group" | "oral" | "generic";

/** Phrase 1 : le comportement ou l'engagement. */
export const BEHAVIOUR: Record<BehaviourTheme, readonly string[]> = {
  participation: [
    "Tu prends la parole en cours et tu fais avancer les échanges.",
    "Tu proposes des idées et tu réponds à celles des autres.",
    "Ta participation a aidé le groupe à avancer.",
    "Tu partages tes idées sans attendre qu’on te le demande.",
  ],
  question: [
    "Tes questions vont au fond du sujet et servent à tout le monde.",
    "Tu cherches à comprendre avant d’appliquer.",
    "Tu poses des questions précises, au bon moment.",
    "Tes questions montrent que tu relies les notions entre elles.",
  ],
  difficulty: [
    "Tu continues à chercher quand un point te résiste.",
    "Tu as tenu bon sur les passages difficiles.",
    "Face à un blocage, tu essaies avant de passer à la suite.",
  ],
  group: [
    "Dans ton groupe, tu as pris ta part du travail commun.",
    "Tu as contribué au travail de ton groupe jusqu’au rendu.",
    "Ton groupe a pu compter sur toi.",
  ],
  oral: [
    "À l’oral, tu as présenté ta partie du travail.",
    "Tu as défendu le travail de ton groupe à l’oral.",
    "Ton passage à l’oral a montré ta part dans le projet.",
  ],
  generic: [
    "Tu as suivi le module jusqu’au bout.",
    "Tu as avancé à ton rythme pendant ce module.",
    "Tu as mené ton travail tout au long du module.",
  ],
};

/** Phrase 2 : le point fort, d'après un critère ou une évaluation (`{x}`). */
export const STRENGTH_CRITERION = [
  "Ton point fort : « {x} », tu peux t’appuyer dessus.",
  "Tu peux avoir confiance en toi sur « {x} ».",
  "« {x} » : c’est là que ton travail est le plus solide.",
] as const;

export const STRENGTH_ASSESSMENT = [
  "Ton meilleur résultat, « {x} », montre ce dont tu es capable.",
  "Tu peux t’appuyer sur ce que tu as réussi dans « {x} ».",
] as const;

export const ENCOURAGEMENT = [
  "Tu as de quoi avancer, fais-toi confiance.",
  "Garde cet élan pour la suite.",
  "Continue, ton travail paie.",
] as const;

/** Phrase 3 : un axe de progrès, d'après le critère le plus faible (`{x}`) ou une étiquette. */
export const AXIS_CRITERION = [
  "Prochaine étape : retravaille « {x} ».",
  "Pour aller plus loin, concentre-toi sur « {x} ».",
  "Ton axe de progrès : « {x} ».",
] as const;

export const AXIS_DIFFICULTY = [
  "Demande de l’aide dès qu’un point te bloque.",
  "Quand un point résiste, parles-en tout de suite.",
] as const;

export const AXIS_VOICE = [
  "Ose partager tes idées plus souvent, elles comptent.",
  "Prends la parole plus tôt : ton avis aide le groupe.",
] as const;
