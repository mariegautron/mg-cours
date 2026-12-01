import { renderToBuffer } from "@react-pdf/renderer";
import { zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";

import { ASSESSMENT_FILES_BUCKET } from "@/lib/assessments/files";
import { buildGridHandout } from "@/lib/assessments/grid-handout";
import {
  buildProjectContext,
  buildQcmPlan,
  exportableAssessments,
  isAssessmentPart,
  PART_FILES,
  qcmCorrectionThemes,
  subjectParts,
  type AssessmentPart,
} from "@/lib/assessments/export";
import { getAssessment, listModuleAssessments } from "@/lib/assessments/queries";
import { getModule, getModuleCourses } from "@/lib/modules/queries";
import { getTeacherName } from "@/lib/outline/queries";
import {
  ProjectContextDocument,
  QcmCorrectionDocument,
  SubjectDocument,
} from "@/lib/pdf/assessment-export";
import { deliverExport } from "@/lib/pdf/export-delivery";
import { loadResourceImages } from "@/lib/pdf/images";
import { pdfTextDeep } from "@/lib/pdf/pdf-text";
import { GridHandoutDocument } from "@/lib/pdf/grid";
import { getModuleProject } from "@/lib/projects/queries";
import { listProjectSurprises } from "@/lib/projects/surprise-queries";
import { getQuizByAssessment, loadBank } from "@/lib/quiz/queries";
import { parseResourceFiles } from "@/lib/resources/files";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Fichiers joints ajoutés au zip tant que le total reste sous cette taille (dépôt `exports` : 50 Mo). */
const ATTACHMENTS_MAX_BYTES = 40 * 1024 * 1024;

function slug(input: string): string {
  return (
    input
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "evaluation"
  );
}

/**
 * Export « Évaluations formatives » pour Moodle. `?assessment=ID&part=subject|criteria|correction` :
 * un PDF ; `?assessment=ID&part=sujet-hyperplanning` : sujet, critères et PDF joints en un seul PDF
 * (Hyperplanning) ; `?assessment=ID` ou sans paramètre : les PDF en zip (un dossier par évaluation, avec les
 * fichiers joints au sujet dans `fichiers-joints/`). Jamais de note, de commentaire ni de contenu
 * « enseignante » : seule la correction type (grille, QCM) sort.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/modules/[id]/evaluations">) {
  try {
    const { id } = await ctx.params;
    const params = new URL(req.url).searchParams;
    const [mod, list, teacherName] = await Promise.all([
      getModule(id),
      listModuleAssessments(id),
      getTeacherName(),
    ]);
    if (!mod) return new Response("Module introuvable", { status: 404 });

    const wanted = params.get("assessment");
    const selected = exportableAssessments(list).filter((a) => !wanted || a.id === wanted);
    if (selected.length === 0) {
      return new Response("Aucune évaluation prête à exporter", { status: 404 });
    }

    const [project, courses] = await Promise.all([getModuleProject(id), getModuleCourses(id)]);
    const numberOf = new Map(courses.map((c, i) => [c.id, i + 1]));
    const courseOf = new Map(courses.map((c) => [c.id, c]));
    const projectContext = project
      ? pdfTextDeep(
          buildProjectContext({
            title: project.title,
            briefMd: project.brief_md,
            clientContextMd: project.client_context_md,
            milestones: project.assessments.map((m) => {
              const course = m.course_id ? courseOf.get(m.course_id) : undefined;
              return {
                title: m.title,
                role: m.project_role,
                sessionNumber: m.course_id ? (numberOf.get(m.course_id) ?? null) : null,
                date: m.date ?? course?.session_date ?? null,
                time: m.oral_start_time?.slice(0, 5) ?? course?.start_time?.slice(0, 5) ?? null,
              };
            }),
            mails: (await listProjectSurprises(project.id)).items.map((mail) => ({
              title: mail.title,
              body: mail.body,
              sessionNumber: mail.courseId ? (numberOf.get(mail.courseId) ?? null) : null,
              date: mail.courseId ? (courseOf.get(mail.courseId)?.session_date ?? null) : null,
            })),
          }),
        )
      : null;

    async function parts(
      assessmentId: string,
    ): Promise<Partial<Record<AssessmentPart, Uint8Array>>> {
      const a = await getAssessment(assessmentId);
      if (!a || a.module_id !== id) return {};
      const context = pdfTextDeep({
        moduleName: mod!.name,
        title: a.title,
        type: a.type,
        durationMinutes: a.duration_minutes,
        teacherName,
        whereToSubmit: a.where_to_submit?.trim() || null,
        // Échéance ou passage : l'heure de l'oral, sinon le début de la séance de rendu.
        time:
          a.oral_start_time?.slice(0, 5) ??
          (a.course_id ? courseOf.get(a.course_id)?.start_time?.slice(0, 5) : null) ??
          null,
        groupGrade: a.is_group_grade,
        date: a.date ?? (a.course_id ? (courseOf.get(a.course_id)?.session_date ?? null) : null),
      });
      const out: Partial<Record<AssessmentPart, Uint8Array>> = {};
      const quiz = await getQuizByAssessment(a.id);
      const sections = subjectParts(a);
      if (sections.length) {
        // Images jointes au sujet et citées dans la consigne : intégrées comme dans les cours.
        const images = await loadResourceImages(
          [{ id: a.id, content: sections.map((s) => s.text).join("\n"), files: a.files }],
          ASSESSMENT_FILES_BUCKET,
        );
        out.subject = new Uint8Array(
          await renderToBuffer(
            SubjectDocument({
              context,
              sections: pdfTextDeep(sections.map((s) => ({ heading: s.heading, text: s.text }))),
              plan: quiz ? pdfTextDeep(buildQcmPlan(quiz)) : null,
              images: images.get(a.id),
            }),
          ),
        );
      }
      if (a.grading_grid) {
        const handout = pdfTextDeep(
          buildGridHandout(a.grading_grid, {
            assessmentTitle: a.title,
            moduleName: mod!.name,
            date: a.date,
            durationMinutes: a.duration_minutes,
            maxScore: a.max_score,
          }),
        );
        out.criteria = new Uint8Array(await renderToBuffer(GridHandoutDocument({ handout })));
      }
      // Projet fil rouge (jalon, oral) : le contexte commun est joint à chaque dossier.
      if (projectContext && a.project_id === project?.id) {
        out.context = new Uint8Array(
          await renderToBuffer(ProjectContextDocument({ context, project: projectContext })),
        );
      }
      // Correction type : seulement quand elle existe (un QCM) ; jalons et oraux n'en ont pas.
      if (quiz) {
        const themes = pdfTextDeep(qcmCorrectionThemes(await loadBank(quiz.id), quiz.rules));
        if (themes.length) {
          out.correction = new Uint8Array(
            await renderToBuffer(QcmCorrectionDocument({ context, themes })),
          );
        }
      }
      return out;
    }

    const part = params.get("part");
    // Hyperplanning n'accepte qu'un PDF de sujet par note : sujet, critères et PDF joints en un seul.
    if (wanted && part === "sujet-hyperplanning") {
      const a = selected[0];
      const rendered = await parts(a.id);
      const pieces: Uint8Array[] = [rendered.subject, rendered.criteria].filter(
        (b): b is Uint8Array => b !== undefined,
      );
      const supabase = await createClient();
      for (const f of parseResourceFiles(a.files)) {
        if (f.mime !== "application/pdf") continue;
        const { data } = await supabase.storage.from(ASSESSMENT_FILES_BUCKET).download(f.path);
        if (data) pieces.push(new Uint8Array(await data.arrayBuffer()));
      }
      if (pieces.length === 0) {
        return new Response("Ce sujet est vide : rien à exporter", { status: 404 });
      }
      const merged = await PDFDocument.create();
      for (const bytes of pieces) {
        try {
          const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const pages = await merged.copyPages(doc, doc.getPageIndices());
          for (const page of pages) merged.addPage(page);
        } catch (error) {
          console.error("[export évaluations] PDF joint illisible", {
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return new Response(new Uint8Array(await merged.save()), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${slug(a.title)}-sujet.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (wanted && isAssessmentPart(part)) {
      const file = (await parts(selected[0].id))[part];
      if (!file) {
        return new Response("Ce document n’existe pas pour cette évaluation", { status: 404 });
      }
      return new Response(new Uint8Array(file), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${slug(selected[0].title)}-${PART_FILES[part]}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const files: Record<string, Uint8Array> = {};
    const supabase = await createClient();
    let attachedBytes = 0;
    const skipped: string[] = [];
    for (const [i, a] of selected.entries()) {
      const folder = `${String(i + 1).padStart(2, "0")}-${slug(a.title)}`;
      const prefix = wanted ? "" : `${folder}/`;
      const rendered = await parts(a.id);
      for (const [key, bytes] of Object.entries(rendered) as [AssessmentPart, Uint8Array][]) {
        files[`${prefix}${PART_FILES[key]}`] = bytes;
      }
      // Fichiers joints au sujet (sujet fourni par l'école, annexes, code de départ), tels quels.
      for (const f of parseResourceFiles(a.files)) {
        if (attachedBytes + f.size > ATTACHMENTS_MAX_BYTES) {
          skipped.push(`${a.title} : ${f.name}`);
          continue;
        }
        const { data, error } = await supabase.storage
          .from(ASSESSMENT_FILES_BUCKET)
          .download(f.path);
        if (error || !data) {
          skipped.push(`${a.title} : ${f.name} (illisible)`);
          continue;
        }
        const bytes = new Uint8Array(await data.arrayBuffer());
        attachedBytes += bytes.length;
        files[`${prefix}fichiers-joints/${f.name}`] = bytes;
      }
    }
    if (skipped.length) {
      files["fichiers-non-inclus.txt"] = new TextEncoder().encode(
        `Ces fichiers joints n'ont pas pu être ajoutés (zip trop lourd ou fichier illisible). Ils restent téléchargeables depuis chaque évaluation.\n\n${skipped.join("\n")}\n`,
      );
    }
    if (Object.keys(files).length === 0) {
      return new Response("Rien à exporter pour ces évaluations", { status: 404 });
    }
    return deliverExport({
      bytes: zipSync(files, { level: 0 }),
      contentType: "application/zip",
      filename: `evaluations-${slug(mod.name)}.zip`,
      moduleId: id,
      kind: wanted ? `evaluation-${wanted}` : "evaluations-zip",
    });
  } catch (error) {
    console.error("[export évaluations] échec", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    const cause = error instanceof Error ? error.message : String(error);
    return new Response(`Export impossible : ${cause.slice(0, 300)}`, { status: 500 });
  }
}
