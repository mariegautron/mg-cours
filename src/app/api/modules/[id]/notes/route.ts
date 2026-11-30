import { buildNotesTable, notesCsv } from "@/lib/assessments/class-notes";
import { isUngradedReview } from "@/lib/assessments/progress-review";
import { listModuleAssessments, moduleStudentAverages } from "@/lib/assessments/queries";
import { getModule } from "@/lib/modules/queries";
import { getSchoolRulesForModule } from "@/lib/settings/rules-queries";

export const runtime = "nodejs";

/** Toutes les notes du module, rattrapages compris (CSV). */
export async function GET(_req: Request, ctx: RouteContext<"/api/modules/[id]/notes">) {
  const { id } = await ctx.params;
  const mod = await getModule(id);
  if (!mod) return new Response("Module introuvable", { status: 404 });
  const [assessments, averages, { grading }] = await Promise.all([
    listModuleAssessments(id),
    moduleStudentAverages(id),
    getSchoolRulesForModule(id),
  ]);
  const table = buildNotesTable(
    assessments.filter((a) => !isUngradedReview(a)),
    averages,
    grading,
  );
  return new Response(notesCsv(table), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="notes-de-la-classe.csv"',
    },
  });
}
