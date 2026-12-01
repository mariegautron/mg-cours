import type { Json } from "@/types/db";
import { formatTime } from "@/lib/modules/course-duration";
import { orderResources } from "@/lib/modules/session-builder";
import { resolveHidden } from "@/lib/present/items";
import { resourceKey } from "@/lib/present/plan";
import {
  studentFacing,
  type ResourceAudience,
  type ResourceKind,
  type ResourceStatus,
} from "@/lib/resources/kind";

export interface CourseExport {
  module: {
    name: string;
    ycode: string | null;
    schoolName: string | null;
    level: string | null;
    year: number;
    /** Année scolaire « 2026-2027 », déduite de la première séance. */
    schoolYear: string;
  };
  courses: {
    number: number;
    title: string;
    sessionDate: string | null;
    /** Horaires « 09:00 », absents si non saisis. */
    startTime?: string | null;
    endTime?: string | null;
    /** Lien des diapositives de la séance. */
    slidesUrl?: string | null;
    objectives: string[];
    material: string | null;
    /** Dernière modification de ses fiches (ISO) ; null sans fiche datée. */
    updatedAt: string | null;
    resources: {
      id: string | null;
      title: string;
      description: string | null;
      content: string | null;
      url: string | null;
      /** Fichiers joints (images des schémas) : `resource.files` tel quel. */
      files: Json | null;
      /** Corrigé : placé après les fiches de la séance, avec son étiquette. */
      answerKey?: boolean;
    }[];
  }[];
}

/** Séance telle que lue en base pour l'export (séances triées par `position`). */
export interface ExportCourseRow {
  id?: string;
  title: string;
  session_date: string | null;
  start_time?: string | null;
  end_time?: string | null;
  slides_url?: string | null;
  /** Éléments « Pour moi » choisis pour la séance (null : valeurs par défaut). */
  hidden_keys?: string[] | null;
  learning_objectives: string[];
  material: string | null;
  course_resource: {
    role: string;
    resource: {
      id?: string;
      files?: Json | null;
      updated_at?: string;
      title: string;
      description: string | null;
      content: string | null;
      url: string | null;
      audience: ResourceAudience;
      status: ResourceStatus;
      kind?: ResourceKind | null;
    } | null;
  }[];
}

/** Types de fiches qui ne vont jamais dans le PDF des cours (ils ont leur propre export ou restent privés). */
const NOT_IN_COURSE_PDF: ReadonlySet<string> = new Set([
  "answer_key",
  "question_bank",
  "teacher_notes",
]);

/** Un corrigé : fiche de type corrigé, ou dont le titre commence par « Corrigé ». */
export const isAnswerKey = (r: { kind?: string | null; title: string }) =>
  r.kind === "answer_key" || /^\s*corrig[ée]/i.test(r.title);

type Row = ExportCourseRow["course_resource"][number]["resource"] & {};

/**
 * Séances du PDF « cours », remis à l'école (et aux étudiant·es en fin de module, sur Moodle) :
 * dans l'ordre du déroulé choisi pour la séance (sinon la principale d'abord), sans fiche réservée à
 * l'enseignante, banque de questions ou note, ni fiche gardée « Pour moi » (mêmes règles que la
 * projection). `withAnswers` (exports pour l'école) : les corrigés de la séance suivent ses fiches ;
 * sans lui (PDF d'une séance donné aux étudiant·es en fin de séance), aucun corrigé.
 */
export function toExportCourses(
  rows: ExportCourseRow[],
  options: { orders?: ReadonlyMap<string, readonly string[]>; withAnswers?: boolean } = {},
): CourseExport["courses"] {
  return rows.map((c, i) => {
    const all = [...c.course_resource]
      .sort((a, b) => (a.role === b.role ? 0 : a.role === "primary" ? -1 : 1))
      .map((cr) => cr.resource)
      .filter((r): r is Row => r !== null);
    const withIds = all.map((r, j) => ({ ...r, id: r.id ?? `sans-id-${j}` }));
    const ordered = orderResources(withIds, c.id ? options.orders?.get(c.id) : null);
    const facing = studentFacing(ordered).filter((r) => !NOT_IN_COURSE_PDF.has(r.kind ?? ""));
    const hidden = resolveHidden(null, c.hidden_keys, facing);
    const shown = [
      ...facing
        .filter((r) => !hidden.has(resourceKey(r.id)) && !isAnswerKey(r))
        .map((r) => ({ ...r, answerKey: false })),
      ...(options.withAnswers ? ordered.filter(isAnswerKey) : []).map((r) => ({
        ...r,
        answerKey: true,
      })),
    ];
    return {
      number: i + 1,
      title: c.title,
      sessionDate: c.session_date,
      startTime: formatTime(c.start_time ?? null) || null,
      endTime: formatTime(c.end_time ?? null) || null,
      slidesUrl: c.slides_url?.trim() || null,
      objectives: c.learning_objectives,
      material: c.material,
      updatedAt:
        shown
          .map((r) => r.updated_at ?? "")
          .sort()
          .at(-1) || null,
      resources: shown.map(({ id, title, description, content, url, files, answerKey }) => ({
        id: id.startsWith("sans-id-") ? null : id,
        title,
        description,
        content,
        url,
        files: files ?? null,
        answerKey,
      })),
    };
  });
}
