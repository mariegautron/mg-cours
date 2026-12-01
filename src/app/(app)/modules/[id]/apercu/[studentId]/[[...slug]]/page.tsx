import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CoursFicheView, CoursListView } from "@/components/modules/espace/course-views";
import { DocumentsView } from "@/components/modules/espace/documents-view";
import {
  EvaluationView,
  EvaluationsListView,
  ProjetView,
} from "@/components/modules/espace/evaluation-views";
import { AccueilView } from "@/components/modules/espace/home-view";
import { EspaceLayout } from "@/components/modules/espace/layout";
import { NotesView } from "@/components/modules/espace/notes-view";
import { type EspaceData, type EspaceSection } from "@/components/modules/espace/shared";
import { FollowUpItems } from "@/components/modules/follow-up-items";
import { ReviewFeedback } from "@/components/modules/review-feedback";
import { loadFollowUp } from "@/lib/deposits/follow-up";
import { createClient } from "@/lib/supabase/server";
import { publishedAppreciation } from "@/lib/appreciations/publication-queries";
import { loadEspace } from "@/lib/modules/espace-queries";
import { loadFrise } from "@/lib/modules/frise-queries";
import { getModule } from "@/lib/modules/queries";
import { notebookStudents } from "@/lib/notebook/notebook";
import { liveQuizForStudent } from "@/lib/quiz/espace-attempt";
import { listPublishedSheets } from "@/lib/result-links/queries";
import { listModuleGroups } from "@/lib/students/queries";

export const metadata: Metadata = { title: "Aperçu de l’espace étudiant·e" };

/**
 * Aperçu en lecture seule de l'espace d'un·e étudiant·e : le contenu qui serait publié maintenant
 * (pas l'ancienne publication) et les résultats réellement publiés pour cette personne. Rien n'est
 * écrit : aucun dépôt, aucune vue comptée.
 */
export default async function PreviewPage({
  params,
}: PageProps<"/modules/[id]/apercu/[studentId]/[[...slug]]">) {
  const { id, studentId, slug = [] } = await params;
  const [mod, frise, espace, groups] = await Promise.all([
    getModule(id),
    loadFrise(id),
    loadEspace(id),
    listModuleGroups(id),
  ]);
  if (!mod || !frise) notFound();
  const student = notebookStudents(groups).find((s) => s.id === studentId);
  if (!student && studentId !== "exemple") notFound();

  const results = student ? await listPublishedSheets(id, student.id) : [];

  // Bandeau du QCM : même règle que le vrai espace (seulement qui a encore à le passer). Le module
  // a déjà été vérifié ci-dessus (getModule ne rend que ceux de l'enseignante).
  const live = student && slug.length === 0 ? await liveQuizForStudent(id, student.id) : null;

  const base = `/modules/${id}/apercu/${studentId}`;
  const data: EspaceData = {
    token: "apercu",
    base,
    firstName: student?.first_name ?? "Prénom",
    frise,
    espace:
      espace && student
        ? {
            ...espace,
            quiz: live
              ? { title: live.title, closesAt: live.closesAt, url: espace.quiz?.url ?? null }
              : null,
          }
        : espace,
    quizMakeupPlanned: !!live?.makeupPlanned,
    results,
    appreciation: student ? await publishedAppreciation(id, student.id) : null,
    publishedAt: null,
    deposits: undefined,
    followUp:
      student && espace
        ? await loadFollowUp(
            await createClient(),
            id,
            student.id,
            espace.evaluations.map((e) => e.id),
          )
        : undefined,
  };
  const [section, arg] = slug;
  const number = Number(arg);

  let current: EspaceSection;
  let body: React.ReactNode;
  if (slug.length === 0) {
    current = "accueil";
    body = <AccueilView data={data} />;
  } else if (section === "documents" && slug.length === 1) {
    current = "documents";
    body = <DocumentsView data={data} />;
  } else if (section === "projet" && slug.length === 1 && espace) {
    current = "projet";
    body = <ProjetView espace={espace} />;
  } else if (section === "evaluation" && slug.length === 1) {
    current = "evaluation";
    body = <EvaluationsListView data={data} />;
  } else if (section === "evaluation" && slug.length === 2 && Number.isInteger(number)) {
    current = "evaluation";
    const evaluation = espace?.evaluations[number - 1];
    const followUp = evaluation ? data.followUp?.[evaluation.id] : undefined;
    body = (
      <EvaluationView
        data={data}
        index={number - 1}
        feedback={
          followUp?.review ? (
            <>
              <ReviewFeedback review={followUp.review} />
              <FollowUpItems
                items={followUp.items}
                fileHref={(it) => `/api/assessments/${evaluation!.id}/submissions/${it.id}`}
              />
            </>
          ) : null
        }
        deposit={
          followUp && !followUp.review ? (
            <FollowUpItems
              items={followUp.items}
              fileHref={(it) => `/api/assessments/${evaluation!.id}/submissions/${it.id}`}
            />
          ) : null
        }
      />
    );
  } else if (section === "cours" && slug.length === 1) {
    current = "cours";
    body = <CoursListView data={data} />;
  } else if (section === "cours" && slug.length === 3) {
    current = "cours";
    body = <CoursFicheView data={data} session={number} index={Number(slug[2])} />;
  } else if (section === "notes" && slug.length === 1) {
    current = "notes";
    body = <NotesView data={data} />;
  } else {
    notFound();
  }

  return (
    <div>
      <div role="note" className="bg-muted border-b px-4 py-2 text-sm">
        <strong>Aperçu en lecture seule</strong> — espace de {data.firstName}. Le contenu est celui
        qui serait publié maintenant ; les notes et l’appréciation sont celles que tu as déjà
        publiées, avec les dépôts et les retours publiés. On ne peut pas déposer ici.{" "}
        <Link href={`/modules/${id}/apercu`} className="underline underline-offset-2">
          Changer d’étudiant·e
        </Link>{" "}
        ·{" "}
        <Link href={`/modules/${id}/frise`} className="underline underline-offset-2">
          Page de publication
        </Link>
      </div>
      <EspaceLayout data={data} current={current}>
        {body}
      </EspaceLayout>
    </div>
  );
}
