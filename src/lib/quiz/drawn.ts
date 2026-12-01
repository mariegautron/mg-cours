import type { DrawnQuestion } from "@/lib/quiz/types";
import type { Json } from "@/types/db";

/**
 * Tirage figé d'une copie (colonne JSON `quiz_attempt.drawn`), seul endroit où sa forme est
 * supposée. Vérifie ce dont dépend la note, sans plus : un vieux tirage auquel manque un texte
 * facultatif reste lisible.
 */
export function drawnQuestions(value: Json | null | undefined): DrawnQuestion[] {
  if (value === null || value === undefined) return [];
  const valid =
    Array.isArray(value) &&
    value.every(
      (q) =>
        typeof q === "object" &&
        q !== null &&
        !Array.isArray(q) &&
        typeof q.question_id === "string" &&
        typeof q.type === "string" &&
        typeof q.points === "number",
    );
  if (!valid) throw new Error("Tirage de la copie illisible");
  return value as unknown as DrawnQuestion[];
}
