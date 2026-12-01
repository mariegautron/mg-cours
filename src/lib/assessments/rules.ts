/** Règles d'enregistrement d'une évaluation. Fonctions pures. */
import { kindOption, type AssessmentKind } from "@/lib/assessments/kind";
import { SCHOOL_GRADE_TYPE } from "@/lib/assessments/module-notes";

/** Coefficient imposé hors de la limite de la base (`coefficient_override` <= 20). */
export function schoolCoefficientTooHigh(d: {
  type?: string;
  kind?: string | null;
  coefficient: number;
}) {
  return isSchoolGrade(d) && d.coefficient > 20;
}

/** « Note de l'école » : choisie par le type unique (lot 5), ou ancien texte de `type`. */
export function isSchoolGrade(d: { type?: string; kind?: string | null }) {
  return d.kind === "school_grade" || d.type?.trim() === SCHOOL_GRADE_TYPE;
}

/**
 * Colonnes du type unique (lot 5) : `kind` écrit quand le formulaire l'envoie ; une Note de
 * l'école, un QCM, des questions ouvertes ou un écrit en classe sont toujours individuels ; une
 * Note de l'école n'a pas de sujet à construire.
 */
export function kindColumns(d: { kind?: string | null; isGroupGrade: boolean }) {
  if (!d.kind) return {};
  const kind = d.kind as AssessmentKind;
  return {
    kind,
    ...(kindOption(kind).individualOnly ? { is_group_grade: false } : {}),
    ...(kind === "school_grade" ? { prep_status: "provided" as const } : {}),
  };
}

/**
 * Seule une « Note de l'école » garde un coefficient saisi : il est imposé par l'école. Toute autre
 * évaluation suit la règle de l'école (groupe / individuel) : rien n'est imposé.
 */
export function coefficientColumns(d: {
  type?: string;
  kind?: string | null;
  coefficient: number;
}) {
  return isSchoolGrade(d)
    ? { coefficient_override: d.coefficient }
    : { coefficient_override: null };
}
