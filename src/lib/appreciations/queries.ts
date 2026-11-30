import "server-only";

import { listModuleAssessments } from "@/lib/assessments/queries";
import { leftStudentIds } from "@/lib/students/enrollment";
import { createClient } from "@/lib/supabase/server";

export interface AppreciationRow {
  student_id: string;
  text: string;
  /** Texte au moment du report dans Hyperplanning (`null` = jamais reporté). */
  reported_text: string | null;
  published_text: string | null;
  status: string | null;
  modified_after_validation_at: string | null;
  raw_memories: string | null;
  private_comment: string | null;
}

export interface AppreciationsData {
  rows: Map<string, AppreciationRow>;
  byStudent: Map<string, string>;
  /** Texte au moment du report dans Hyperplanning (absent = jamais reporté). */
  reported: Map<string, string>;
}

/** Appréciations d'un module. */
export async function listAppreciations(moduleId: string): Promise<AppreciationsData> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appreciation")
    .select(
      "student_id, text, reported_text, published_text, status, modified_after_validation_at, raw_memories, private_comment",
    )
    .eq("module_id", moduleId);
  if (error) throw error;
  return {
    rows: new Map(data.map((r) => [r.student_id, r])),
    byStudent: new Map(data.map((r) => [r.student_id, r.text])),
    reported: new Map(
      data.flatMap((r) =>
        r.reported_text !== null ? [[r.student_id, r.reported_text] as const] : [],
      ),
    ),
  };
}

export interface AppreciationProgress {
  /** Appréciations non vides. */
  written: number;
  /** Étudiant·es du module. */
  total: number;
  /** Toutes les évaluations du module (hors bonus et rattrapages) ont au moins une note. */
  allGraded: boolean;
}

/** Avancement des appréciations d'un module (étape « Appréciations », tâche « À faire »). Protégé : 0 en cas d'erreur. */
export async function getAppreciationProgress(moduleId: string): Promise<AppreciationProgress> {
  try {
    const supabase = await createClient();
    const [{ data: members }, { data: rows }, assessments, left] = await Promise.all([
      supabase
        .from("group_member")
        .select("student_id, student_group!inner(module_id)")
        .eq("student_group.module_id", moduleId),
      supabase.from("appreciation").select("student_id, text").eq("module_id", moduleId),
      listModuleAssessments(moduleId),
      leftStudentIds(moduleId),
    ]);
    // Une personne partie du module sort du compte (« Appréciations X / N »).
    const ids = new Set((members ?? []).map((m) => m.student_id).filter((sid) => !left.has(sid)));
    const written = (rows ?? []).filter(
      (r) => r.text.trim() !== "" && ids.has(r.student_id),
    ).length;
    const counted = assessments.filter((a) => !a.makeup_of_id && !a.is_bonus);
    return {
      written,
      total: ids.size,
      allGraded: counted.length > 0 && counted.every((a) => a.gradeCount > 0),
    };
  } catch {
    return { written: 0, total: 0, allGraded: false };
  }
}

/** Formulations de Marie par partie du gabarit. Protégé : table absente → listes vides. */
export async function listPhrases(): Promise<
  Record<"strength" | "axis" | "encouragement", { id: string; text: string }[]>
> {
  const out = { strength: [], axis: [], encouragement: [] } as Record<
    "strength" | "axis" | "encouragement",
    { id: string; text: string }[]
  >;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("appreciation_phrase")
      .select("id, part, text")
      .order("created_at", { ascending: true });
    if (error) return out;
    for (const r of data ?? []) {
      if (r.part === "strength" || r.part === "axis" || r.part === "encouragement")
        out[r.part].push({ id: r.id, text: r.text });
    }
  } catch {
    // table absente : on garde les formulations de l'appli
  }
  return out;
}
