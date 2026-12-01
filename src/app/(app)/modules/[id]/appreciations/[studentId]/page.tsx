import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppreciationBasisPanel } from "@/components/appreciations/appreciation-basis";
import { AppreciationWorkspace } from "@/components/appreciations/appreciation-workspace";
import { sortRows } from "@/lib/appreciations/appreciation";
import { getAppreciationBasis } from "@/lib/appreciations/basis-queries";
import { listAppreciations } from "@/lib/appreciations/queries";
import { isReviewStatus, reviewStatus, type ReviewStatus } from "@/lib/appreciations/review";
import { moduleStudentAverages } from "@/lib/assessments/queries";
import { bonusLine } from "@/lib/assessments/score-scale";
import { getModule } from "@/lib/modules/queries";
import { notebookStudents } from "@/lib/notebook/notebook";
import { getModuleProject } from "@/lib/projects/queries";
import { getSchoolRulesForModule } from "@/lib/settings/rules-queries";
import { getStudent, listModuleGroups } from "@/lib/students/queries";

export const metadata: Metadata = { title: "Appréciation" };

/** Appréciation d'une personne, sur un écran : ce que Marie sait à gauche, son texte à droite. */
export default async function AppreciationPage({
  params,
  searchParams,
}: PageProps<"/modules/[id]/appreciations/[studentId]">) {
  const { id, studentId } = await params;
  const { filtre } = await searchParams;
  const filter: ReviewStatus | "all" = isReviewStatus(filtre) ? filtre : "all";
  const [mod, student, appreciations, averages, rules, basis, groups, project] = await Promise.all([
    getModule(id),
    getStudent(studentId),
    listAppreciations(id),
    moduleStudentAverages(id),
    getSchoolRulesForModule(id),
    getAppreciationBasis(id, studentId),
    listModuleGroups(id),
    getModuleProject(id),
  ]);
  if (!mod || !student) notFound();

  const found = averages.find((a) => a.student.id === studentId);
  const ordered = sortRows(
    notebookStudents(groups).map((s) => ({
      id: s.id,
      firstName: s.first_name,
      lastName: s.last_name,
      status: reviewStatus(appreciations.rows.get(s.id)),
    })),
  );
  const at = ordered.findIndex((s) => s.id === studentId);
  const base = `/modules/${id}/appreciations`;
  const hrefFor = (sid: string, f: ReviewStatus | "all" = filter) =>
    `${base}/${sid}${f === "all" ? "" : `?filtre=${f}`}`;
  const matches = (f: ReviewStatus | "all") => (s: (typeof ordered)[number]) =>
    f === "all" || s.status === f;
  const link = (s: (typeof ordered)[number] | undefined) =>
    s ? { href: hrefFor(s.id), name: `${s.firstName} ${s.lastName}` } : null;
  // Filtre : la personne affichée si elle en fait partie, sinon la première du filtre.
  const filterHref = (f: ReviewStatus | "all") => {
    const list = ordered.filter(matches(f));
    return hrefFor((list.find((s) => s.id === studentId) ?? list[0])?.id ?? studentId, f);
  };
  const row = appreciations.rows.get(studentId);

  return (
    <AppreciationWorkspace
      position={at + 1}
      total={ordered.length}
      validated={ordered.filter((s) => s.status === "validated").length}
      filter={filter}
      filterHrefs={{
        all: filterHref("all"),
        to_review: filterHref("to_review"),
        validated: filterHref("validated"),
        rejected: filterHref("rejected"),
      }}
      prev={link(ordered.slice(0, Math.max(0, at)).filter(matches(filter)).at(-1))}
      next={link(ordered.slice(at + 1).find(matches(filter)))}
      people={ordered.map((s) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        status: s.status,
        href: hrefFor(s.id),
      }))}
      basis={
        <AppreciationBasisPanel
          excluded={found?.excluded ?? []}
          lines={found?.lines ?? []}
          average={found?.average.average ?? null}
          bonusText={
            found?.bonusEffect && found.bonusEffect >= 0.005 ? bonusLine(found.bonusEffect) : null
          }
          basis={basis}
        />
      }
      editor={{
        moduleId: id,
        studentId,
        firstName: student.first_name,
        lastName: student.last_name,
        initial: row?.text ?? "",
        initialStatus: reviewStatus(row),
        initialModifiedAt: row?.modified_after_validation_at ?? null,
        initialMemories: row?.raw_memories ?? "",
        initialComment: row?.private_comment ?? "",
        otherTexts: [...appreciations.byStudent]
          .filter(([sid]) => sid !== studentId)
          .map(([, text]) => text),
        isSimulation: !!project?.client_context_md?.trim(),
        max: rules.appreciationMax,
        backHref: base,
      }}
    />
  );
}
