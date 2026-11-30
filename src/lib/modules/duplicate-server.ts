import "server-only";

import { copyAssessmentFiles } from "@/lib/assessments/copy-files";
import { ASSESSMENT_FILES_BUCKET } from "@/lib/assessments/files";
import { planAssessmentCopy } from "@/lib/modules/duplicate-evaluations";
import { parseResourceFiles } from "@/lib/resources/files";
import type { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/db";

type Client = Awaited<ReturnType<typeof createClient>>;

export type DuplicateResult =
  | { ok: true; id: string }
  /** `leftover` : la copie incomplète n'a pas pu être retirée. */
  | { ok: false; leftover: boolean; cause: unknown };

/** Rend les données, ou lève l'erreur de la base. */
function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

/**
 * Copie un module en entier, ou rien : à la première erreur, la copie commencée (et ses fichiers)
 * est retirée. Les identifiants sont choisis ici, pour tout insérer par lots. Ne copie ni notes, ni
 * dates, ni groupes ; les ressources et les grilles sont référencées, pas dupliquées.
 */
export async function duplicateModuleContent(
  supabase: Client,
  ownerId: string,
  source: Tables<"module">,
  target: { name: string; year: number },
): Promise<DuplicateResult> {
  const moduleId = crypto.randomUUID();
  const copiedPaths: string[] = [];
  try {
    // Tout est lu avant d'écrire : une lecture qui échoue ne laisse aucune copie.
    const [courses, retained, project, assessments] = await Promise.all([
      supabase
        .from("course")
        .select("*, course_resource(resource_id, role)")
        .eq("module_id", source.id)
        .order("position")
        .then(check),
      supabase.from("module_resource").select("resource_id").eq("module_id", source.id).then(check),
      supabase
        .from("module_project")
        .select("*, project_theme(title, description_md, position)")
        .eq("module_id", source.id)
        .maybeSingle()
        .then(check),
      supabase
        .from("assessment")
        .select("*")
        .eq("module_id", source.id)
        .order("created_at")
        .then(check),
    ]);

    check(
      await supabase.from("module").insert({
        id: moduleId,
        name: target.name,
        year: target.year,
        school_id: source.school_id,
        level: source.level,
        ycode: source.ycode,
        total_hours: source.total_hours,
        hourly_rate: source.hourly_rate,
        slides_url: source.slides_url,
        student_intro: source.student_intro,
        hours_lecture: source.hours_lecture,
        hours_td: source.hours_td,
        hours_tp: source.hours_tp,
      }),
    );

    const courseIds = new Map((courses ?? []).map((c) => [c.id, crypto.randomUUID()]));
    if (courses?.length) {
      check(
        await supabase.from("course").insert(
          courses.map((c) => ({
            id: courseIds.get(c.id),
            module_id: moduleId,
            title: c.title,
            position: c.position,
            type: c.type,
            learning_objectives: c.learning_objectives,
            animation_notes: c.animation_notes,
            assessment_notes: c.assessment_notes,
            material: c.material,
            prep_status: c.prep_status,
          })),
        ),
      );
    }
    const links = (courses ?? []).flatMap((c) =>
      c.course_resource.map((r) => ({
        course_id: courseIds.get(c.id)!,
        resource_id: r.resource_id,
        role: r.role,
      })),
    );
    if (links.length) check(await supabase.from("course_resource").insert(links));
    if (retained?.length) {
      check(
        await supabase
          .from("module_resource")
          .insert(retained.map((r) => ({ module_id: moduleId, resource_id: r.resource_id }))),
      );
    }

    const projectId = project ? crypto.randomUUID() : null;
    if (project && projectId) {
      check(
        await supabase.from("module_project").insert({
          id: projectId,
          module_id: moduleId,
          title: project.title,
          brief_md: project.brief_md,
          client_context_md: project.client_context_md,
        }),
      );
      if (project.project_theme.length) {
        check(
          await supabase
            .from("project_theme")
            .insert(project.project_theme.map((t) => ({ ...t, project_id: projectId }))),
        );
      }
    }

    // Une par une : toutes n'ont pas les mêmes colonnes (coefficient imposé).
    for (const a of assessments ?? []) {
      const id = crypto.randomUUID();
      check(
        await supabase
          .from("assessment")
          .insert({ ...planAssessmentCopy(a, { moduleId, courseIds, projectId }), id }),
      );
      // Copie réelle dans le stockage : supprimer l'ancien module ne doit jamais casser le nouveau.
      const { copied, failed } = await copyAssessmentFiles(
        supabase,
        ownerId,
        parseResourceFiles(a.files),
        id,
      );
      copiedPaths.push(...copied.map((f) => f.path));
      if (failed.length) throw new Error(`${failed.length} fichier(s) non copié(s)`);
      if (copied.length)
        check(await supabase.from("assessment").update({ files: copied }).eq("id", id));
    }
    return { ok: true, id: moduleId };
  } catch (cause) {
    // La base retire en cascade tout ce qui dépend du nouveau module ; l'original n'est pas touché.
    const { error } = await supabase.from("module").delete().eq("id", moduleId);
    if (error) return { ok: false, leftover: true, cause };
    if (copiedPaths.length) {
      const { error: storageError } = await supabase.storage
        .from(ASSESSMENT_FILES_BUCKET)
        .remove(copiedPaths);
      if (storageError) console.error("Duplication : fichiers copiés non retirés", storageError);
    }
    return { ok: false, leftover: false, cause };
  }
}
