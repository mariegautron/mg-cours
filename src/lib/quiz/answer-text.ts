import { readAnswer } from "@/lib/quiz/grading";
import type { DrawnQuestion } from "@/lib/quiz/types";

/**
 * Réponse lisible quel que soit le type : texte libre, nombre, ou choix cochés. `index` : place de
 * la question dans le tirage (0 pour la première).
 */
export function answerText(
  question: DrawnQuestion,
  index: number,
  answers: Readonly<Record<string, unknown>>,
): string {
  const raw = answers[String(index + 1)] ?? answers[question.question_id] ?? answers[String(index)];
  const answer = readAnswer(raw, question);
  if (!answer) return "";
  if ("text" in answer) return answer.text;
  if ("number" in answer) return answer.number;
  return answer.choices.map((c) => `☑ ${question.choices[c]?.text ?? `choix ${c + 1}`}`).join("\n");
}
