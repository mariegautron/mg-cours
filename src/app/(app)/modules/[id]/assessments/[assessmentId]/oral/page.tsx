import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  buildSessionSections,
  toObservationLines,
} from "@/app/(app)/modules/[id]/assessments/grading-sections";
import { OralPlan, type PlanSlot } from "@/components/assessments/oral-plan";
import { SubjectStatusBadge } from "@/components/assessments/subject-status-badge";
import { OralStage, type StageSlot } from "@/components/assessments/oral-stage";
import {
  getAssessment,
  getGradesByAssessment,
  listComments,
  listGroupGradeMembers,
} from "@/lib/assessments/queries";
import { isOralAssessment, oralSchedule, slotDuration } from "@/lib/assessments/oral";
import { getModule } from "@/lib/modules/queries";
import { listModuleObservations } from "@/lib/notebook/queries";
import { themeTitleByGroup } from "@/lib/projects/queries";
import { createClient } from "@/lib/supabase/server";
import { buildSpaceInits } from "@/lib/assessments/space-init";

export async function generateMetadata({
  params,
}: PageProps<"/modules/[id]/assessments/[assessmentId]/oral">): Promise<Metadata> {
  const { assessmentId } = await params;
  const assessment = await getAssessment(assessmentId);
  return { title: assessment ? `Oral — ${assessment.title}` : "Oral" };
}

export default async function OralPage({
  params,
}: PageProps<"/modules/[id]/assessments/[assessmentId]/oral">) {
  const { id, assessmentId } = await params;
  const supabase = await createClient();
  const [mod, assessment, grades, comments, moduleObservations, { data: slotRows }] =
    await Promise.all([
      getModule(id),
      getAssessment(assessmentId),
      getGradesByAssessment(assessmentId, { skipRewrite: true }),
      listComments(),
      listModuleObservations(id),
      supabase.from("oral_slot").select("*").eq("assessment_id", assessmentId).order("position"),
    ]);
  if (!mod || !assessment || assessment.module_id !== id) notFound();
  if (!isOralAssessment(assessment)) notFound();

  const [overrideRows, themes] = await Promise.all([
    listGroupGradeMembers(grades.filter((g) => g.student_group_id).map((g) => g.id)),
    themeTitleByGroup(assessment.project_id),
  ]);

  const rows = (slotRows ?? []).filter((r) =>
    assessment.groups.some((g) => g.id === r.student_group_id),
  );
  const durations = rows.map((r) => slotDuration(r.duration_minutes, assessment.duration_minutes));
  // Sans heure de début réglée, les créneaux partent de l'heure de la séance rattachée.
  const { data: courseRow } = assessment.course_id
    ? await supabase
        .from("course")
        .select("start_time")
        .eq("id", assessment.course_id)
        .maybeSingle()
    : { data: null };
  const schedule = oralSchedule(
    assessment.oral_start_time ?? courseRow?.start_time ?? null,
    durations,
  );
  const slots: (PlanSlot & StageSlot)[] = rows.map((r, i) => {
    const group = assessment.groups.find((g) => g.id === r.student_group_id)!;
    return {
      id: r.id,
      groupId: group.id,
      groupName: group.name,
      method: r.order_method,
      durationMinutes: r.duration_minutes,
      effectiveMinutes: durations[i],
      start: schedule[i].start,
      end: schedule[i].end,
      status: r.status,
      members: group.members.map((m) => `${m.first_name} ${m.last_name}`),
      theme: themes[group.id] ?? null,
    };
  });

  // Les copies suivent l'ordre de passage ; les groupes sans créneau viennent après.
  const sections = buildSessionSections({
    moduleId: id,
    assessment,
    grades,
    overrideRows,
    observations: toObservationLines(moduleObservations),
    themes,
  }).map((section) => ({
    ...section,
    items: [...section.items].sort((a, b) => {
      const rank = (itemId: string) => {
        const i = slots.findIndex((s) => s.groupId === itemId);
        return i === -1 ? slots.length : i;
      };
      return rank(a.id) - rank(b.id);
    }),
  }));
  const orderedSlots = slots;

  // Espaces de correction (lettres, notes privées, récapitulatif), un par groupe dans l'ordre de passage.
  const { oralCriteria, spaces, schoolRule } = await buildSpaceInits({
    id,
    assessmentId,
    assessment,
    grades,
    overrideRows,
    subjects: orderedSlots.flatMap((slot) => {
      const group = assessment.groups.find((g) => g.id === slot.groupId);
      return group
        ? [
            {
              id: group.id,
              isGroup: true,
              members: group.members.map((m) => ({
                id: m.id,
                name: `${m.first_name} ${m.last_name}`,
              })),
            },
          ]
        : [];
    }),
  });

  return (
    <div className="mx-auto max-w-[96rem] space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1>Faire passer l’oral</h1>
        {/* Même repère que les autres évaluations : l'état du sujet, et la préparation complète
            (« Prêt pour le jour J ? ») à un clic, sur la page de l'évaluation. */}
        <SubjectStatusBadge
          moduleId={id}
          assessmentId={assessmentId}
          title={assessment.title}
          status={assessment.prep_status}
        />
        <Link
          href={`/modules/${id}/assessments/${assessmentId}#dayj-top`}
          className="text-sm underline-offset-2 hover:underline"
        >
          Prêt pour le jour J ?
        </Link>
        <Link
          href={`/modules/${id}/assessments/${assessmentId}/consignes`}
          className="text-sm underline underline-offset-2"
        >
          Voir les consignes comme l’étudiant·e
        </Link>
      </div>

      <details
        open={orderedSlots.length === 0 || !assessment.duration_minutes}
        className="rounded-lg border px-3 py-1.5"
      >
        <summary className="cursor-pointer text-base font-medium">
          Ordre de passage et créneaux
          {orderedSlots.length > 0 ? (
            <span className="text-muted-foreground text-base font-normal">
              {" "}
              · {orderedSlots.length} groupe{orderedSlots.length > 1 ? "s" : ""}
              {orderedSlots[0].start && orderedSlots[orderedSlots.length - 1].end
                ? ` · ${orderedSlots[0].start}–${orderedSlots[orderedSlots.length - 1].end}`
                : ""}
            </span>
          ) : null}
        </summary>
        <div className="mt-4">
          <OralPlan
            moduleId={id}
            assessmentId={assessmentId}
            groups={assessment.groups.map((g) => ({ id: g.id, name: g.name }))}
            slots={orderedSlots}
            startTime={assessment.oral_start_time?.slice(0, 5) ?? null}
            durationMinutes={assessment.duration_minutes}
            orderSeed={rows.find((r) => r.order_seed)?.order_seed ?? null}
          />
        </div>
      </details>

      {orderedSlots.length > 0 ? (
        <OralStage
          moduleId={id}
          assessmentId={assessmentId}
          slots={orderedSlots}
          sections={sections}
          grid={assessment.grading_grid}
          maxScore={assessment.maxScore}
          comments={comments}
          autoValidatedIds={assessment.auto_validated_criterion_ids}
          subject={mod.name}
          absenceRule={schoolRule}
          spaces={Object.keys(spaces).length > 0 ? spaces : undefined}
          observationGroups={orderedSlots.map((slot) => ({
            id: slot.groupId,
            name: slot.groupName,
            members: (assessment.groups.find((g) => g.id === slot.groupId)?.members ?? []).map(
              (m) => ({ id: m.id, name: `${m.first_name} ${m.last_name}` }),
            ),
          }))}
          oralObservations={Object.fromEntries(
            moduleObservations
              .filter((o) => o.assessment_id === assessmentId)
              .map((o) => [o.student_id, { note: o.note ?? "", isPrivate: o.is_private }]),
          )}
          oralCriteria={Object.keys(spaces).length > 0 ? oralCriteria : undefined}
        />
      ) : (
        <p className="text-muted-foreground">
          Établissez l’ordre de passage pour ouvrir le chronomètre et la grille.
        </p>
      )}
    </div>
  );
}
