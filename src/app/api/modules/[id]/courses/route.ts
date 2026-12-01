import { renderToBuffer } from "@react-pdf/renderer";
import { zipSync } from "fflate";

import { CourseDocument, ModuleCoursesDocument } from "@/lib/pdf/courses";
import { getCourseExport } from "@/lib/modules/queries";
import { deliverExport } from "@/lib/pdf/export-delivery";
import type { ImageMap } from "@/lib/pdf/markdown-view";
import { loadResourceImages } from "@/lib/pdf/images";
import { pdfTextDeep } from "@/lib/pdf/pdf-text";
import { parseResourceFiles } from "@/lib/resources/files";
import { getTeacherName } from "@/lib/outline/queries";

export const runtime = "nodejs";
// 25 fiches avec le rendu PDF dépassent la durée par défaut d'une fonction : on laisse le maximum
// du plan plutôt que de couper net (la coupure renvoie une page d'erreur, pas notre message).
export const maxDuration = 60;

function slug(input: string): string {
  return (
    input
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "cours"
  );
}

/**
 * `?format=pdf` (défaut) : un seul PDF avec toutes les séances, pour l'école (corrigés compris).
 * `?format=zip` : un PDF par séance dans une archive, pour l'école (corrigés compris).
 * `?number=N` : le PDF de la seule séance N pour les étudiant·es (écran de fin de séance), sans
 * corrigé.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/modules/[id]/courses">) {
  try {
    return await exportCourses(req, ctx);
  } catch (error) {
    // Visible dans les journaux de la fonction (Vercel → Logs) : module, format et cause.
    const { id } = await ctx.params;
    console.error("[export cours] échec", {
      moduleId: id,
      query: new URL(req.url).search,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    // La réponse n'est lue que par l'enseignante connectée : la cause s'affiche en ouvrant le lien.
    const cause = error instanceof Error ? error.message : String(error);
    return new Response(`Export impossible : ${cause.slice(0, 300)}`, { status: 500 });
  }
}

async function exportCourses(req: Request, ctx: RouteContext<"/api/modules/[id]/courses">) {
  const { id } = await ctx.params;
  const params = new URL(req.url).searchParams;
  const format = params.get("format") === "zip" ? "zip" : "pdf";
  const numberParam = params.get("number");

  const [raw, teacherName] = await Promise.all([
    getCourseExport(id, { withAnswers: numberParam === null }),
    getTeacherName(),
  ]);
  if (!raw) return new Response("Module introuvable", { status: 404 });
  // Emoji et caractères absents des polices du PDF : remplacés ou retirés avant le rendu.
  const data = pdfTextDeep(raw);
  if (data.courses.length === 0) {
    return new Response("Aucune séance à exporter", { status: 404 });
  }

  // Schémas des fiches (PNG/JPEG du bucket privé) : intégrés au PDF avec leur légende.
  const images = await loadResourceImages(data.courses.flatMap((c) => c.resources));
  for (const course of data.courses) {
    for (const r of course.resources) {
      const embedded = (r.id && images.get(r.id)) || undefined;
      (r as { images?: ImageMap }).images = embedded;
      // Les autres fichiers joints (PDF, diapos, images non citées) : nommés sous la fiche.
      (r as { attachments?: string[] }).attachments = parseResourceFiles(r.files)
        .map((f) => f.name)
        .filter((name) => !embedded?.[name]);
    }
  }

  const mod = { ...data.module, teacherName };
  const base = slug(mod.name);

  if (numberParam !== null) {
    const course = data.courses.find((c) => c.number === Number(numberParam));
    if (!course) return new Response("Séance introuvable", { status: 404 });
    const buffer = await renderToBuffer(
      CourseDocument({ mod, course, total: data.courses.length }),
    );
    return deliverExport({
      bytes: buffer,
      contentType: "application/pdf",
      filename: `cours-${base}-seance-${course.number}.pdf`,
      moduleId: id,
      kind: `cours-seance-${course.number}`,
    });
  }

  if (format === "pdf") {
    const buffer = await renderToBuffer(ModuleCoursesDocument({ mod, courses: data.courses }));
    return deliverExport({
      bytes: buffer,
      contentType: "application/pdf",
      filename: `cours-${base}.pdf`,
      moduleId: id,
      kind: "cours-pdf",
    });
  }

  const files: Record<string, Uint8Array> = {};
  for (const course of data.courses) {
    const buffer = await renderToBuffer(
      CourseDocument({ mod, course, total: data.courses.length }),
    );
    const name = `${String(course.number).padStart(2, "0")}-${slug(course.title)}.pdf`;
    files[name] = new Uint8Array(buffer);
  }
  return deliverExport({
    bytes: zipSync(files, { level: 0 }),
    contentType: "application/zip",
    filename: `cours-${base}.zip`,
    moduleId: id,
    kind: "cours-zip",
  });
}
