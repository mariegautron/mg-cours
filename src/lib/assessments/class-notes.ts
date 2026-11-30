import type { AverageLine } from "@/lib/assessments/queries";
import { toCsv } from "@/lib/export/csv";
import { toTwenty, weightedAverage, type GradingRules } from "@/lib/ynov/notation";

/** Toutes les notes de la classe, évaluations réunies. Fonctions pures. */
export interface NotesAssessment {
  id: string;
  title: string;
  isBonus: boolean;
}

export interface NotesCell {
  /** Note sur 20, ou `null` sans note. */
  value: number | null;
  /** Note venant d'un rattrapage : elle remplace celle de l'évaluation d'origine. */
  makeup: boolean;
  excused: boolean;
}

export interface NotesRow {
  studentId: string;
  firstName: string;
  lastName: string;
  cells: NotesCell[];
  groupAverage: number | null;
  individualAverage: number | null;
  finalAverage: number | null;
}

export interface NotesTable {
  assessments: NotesAssessment[];
  rows: NotesRow[];
}

interface SourceAssessment {
  id: string;
  title: string;
  date: string | null;
  makeup_of_id: string | null;
  is_bonus: boolean;
}

interface SourceStudent {
  student: { id: string; first_name: string; last_name: string };
  lines: readonly AverageLine[];
  average: { average: number | null };
  /** Évaluations où la personne est absente excusée. */
  excusedIds: readonly string[];
}

export function buildNotesTable(
  /** Sans les points d'étape non notés. */
  assessments: readonly SourceAssessment[],
  students: readonly SourceStudent[],
  rules: GradingRules,
): NotesTable {
  const columns = assessments
    .filter((a) => !a.makeup_of_id)
    .sort(
      (a, b) =>
        (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
        a.title.localeCompare(b.title, "fr", { numeric: true }),
    );
  const averageOf = (lines: readonly AverageLine[], kind: AverageLine["kind"]) =>
    weightedAverage(
      lines.filter((l) => l.kind === kind && !l.isBonus),
      rules,
    ).average;

  return {
    assessments: columns.map((a) => ({ id: a.id, title: a.title, isBonus: a.is_bonus })),
    rows: students.map(({ student, lines, average, excusedIds }) => ({
      studentId: student.id,
      firstName: student.first_name,
      lastName: student.last_name,
      cells: columns.map((a): NotesCell => {
        const makeupIds = assessments.filter((m) => m.makeup_of_id === a.id).map((m) => m.id);
        const makeup = lines.find((l) => makeupIds.includes(l.assessmentId));
        const line = makeup ?? lines.find((l) => l.assessmentId === a.id);
        return {
          value: line ? toTwenty(line.value, line.max) : null,
          makeup: !!makeup,
          excused: excusedIds.includes(a.id),
        };
      }),
      groupAverage: averageOf(lines, "group"),
      individualAverage: averageOf(lines, "individual"),
      finalAverage: average.average,
    })),
  };
}

const fmt = (n: number) => n.toFixed(2).replace(".", ",");

/** Texte d'une cellule : « 14,50 », « 12,00 (R) », « Absence excusée » ou vide. */
export function notesCellText(cell: NotesCell): string {
  if (cell.value !== null) return cell.makeup ? `${fmt(cell.value)} (R)` : fmt(cell.value);
  return cell.excused ? "Absence excusée" : "";
}

export function averageText(value: number | null): string {
  return value === null ? "" : fmt(value);
}

/** CSV du tableau : Nom, Prénom (ordre d'Hyperplanning), une colonne par évaluation, les moyennes. */
export function notesCsv(table: NotesTable): string {
  return toCsv(
    [
      "Nom",
      "Prénom",
      ...table.assessments.map((a) => a.title),
      "Moyenne groupe",
      "Moyenne individuelle",
      "Moyenne finale",
    ],
    table.rows.map((r) => [
      r.lastName,
      r.firstName,
      ...r.cells.map(notesCellText),
      averageText(r.groupAverage),
      averageText(r.individualAverage),
      averageText(r.finalAverage),
    ]),
  );
}
