import type { AssessmentDetail } from "@/lib/assessments/queries";
import type { gradingTargets } from "@/lib/assessments/targets";
import { groupByOwner } from "@/lib/projects/submission-items";
import type { Tables } from "@/types/db";

type Item = Tables<"submission_item">;

/** Rendus de chaque personne ou groupe, avec l'historique des envois remplacés. Fonction pure. */
export function submissionRows(input: {
  assessment: Pick<AssessmentDetail, "is_group_grade" | "groups">;
  targets: ReturnType<typeof gradingTargets>;
  items: readonly Item[];
  replaced: readonly Item[];
}) {
  const { assessment, targets, items, replaced } = input;
  const nameOf = new Map(
    [...targets.flatMap((t) => t.students), ...assessment.groups.flatMap((g) => g.members)].map(
      (s) => [s.id, `${s.first_name} ${s.last_name}`],
    ),
  );
  const withAuthor = (item: Item) => ({
    ...item,
    submitted_by_name: item.submitted_by_student_id
      ? (nameOf.get(item.submitted_by_student_id) ?? null)
      : null,
  });
  const byOwner = groupByOwner(items.map(withAuthor));
  const rowFor = (kind: "group" | "student", id: string, name: string) => {
    const mine = replaced.filter((r) => (r.group_id ?? r.student_id) === id).map(withAuthor);
    const batches = new Map<string, typeof mine>();
    for (const r of mine) {
      const batch = r.batch_id ?? r.id;
      batches.set(batch, [...(batches.get(batch) ?? []), r]);
    }
    const history = [...batches]
      .map(([key, list]) => ({
        key,
        at: list[0].submitted_at ?? list[0].created_at,
        by: list[0].submitted_by_name,
        items: list,
      }))
      // L'envoi le plus récent d'abord.
      .sort((a, b) => b.at.localeCompare(a.at));
    return {
      owner: { kind, id },
      name,
      items: byOwner.get(id) ?? [],
      versions: new Set(mine.flatMap((r) => r.batch_id ?? [])).size + 1,
      history,
    };
  };
  return assessment.is_group_grade
    ? targets.map(({ group }) => rowFor("group", group.id, group.name))
    : targets.flatMap(({ students }) =>
        students.map((s) => rowFor("student", s.id, `${s.first_name} ${s.last_name}`)),
      );
}
