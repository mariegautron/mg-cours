import { cache } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { CoursListView, CoursFicheView } from "@/components/modules/espace/course-views";
import { DocumentsView } from "@/components/modules/espace/documents-view";
import {
  EvaluationView,
  EvaluationsListView,
  ProjetView,
} from "@/components/modules/espace/evaluation-views";
import { AccueilView } from "@/components/modules/espace/home-view";
import { EspaceLayout } from "@/components/modules/espace/layout";
import { NotesView } from "@/components/modules/espace/notes-view";
import { Empty, type EspaceData, type EspaceSection } from "@/components/modules/espace/shared";
import { DepositBox } from "@/components/modules/deposit-box";
import { dueLabel } from "@/lib/modules/espace";
import { getDeposit } from "@/app/espace/[token]/deposit-actions";
import { EspaceError } from "@/components/modules/espace-shell";
import { APP_NAME } from "@/lib/brand";
import { callStudentView, studentFeedbackPath } from "@/lib/modules/student-public";
import { publishedAppreciationForToken } from "@/lib/appreciations/publication-queries";
import { liveQuizForToken } from "@/lib/quiz/espace-attempt";
import { loadPublishedReview } from "@/lib/assessments/review-public";
import { FollowUpItems } from "@/components/modules/follow-up-items";
import { followUpForToken } from "@/lib/deposits/follow-up";
import { ReviewFeedback } from "@/components/modules/review-feedback";

export const dynamic = "force-dynamic";
// Un seul appel par requête, partagé entre l'aperçu du lien et la page.
const loadView = cache((token: string, count: boolean) => callStudentView(token, count));

/** Aperçu du lien personnel : le nom du module, « Marelle » en second ; jamais le prénom. */
export async function generateMetadata({
  params,
}: PageProps<"/espace/[token]/[[...slug]]">): Promise<Metadata> {
  const { token, slug = [] } = await params;
  const res = await loadView(token, slug.length === 0);
  const title = res.status === "ok" && res.content ? res.content.frise.moduleName : "Mon espace";
  return {
    title,
    description: "Ton espace de cours : séances, documents, évaluations et résultats.",
    openGraph: { title: `${title} · ${APP_NAME}`, siteName: APP_NAME },
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** Tableau de bord du cours d'une personne : une seule page à segments, jamais indexée. */
export default async function EspacePage({ params }: PageProps<"/espace/[token]/[[...slug]]">) {
  const { token, slug = [] } = await params;
  const [section, arg] = slug;
  // La consultation n'est comptée qu'à l'accueil.
  const res = await loadView(token, slug.length === 0);
  if (res.status !== "ok") return <EspaceError status={res.status} tone="tu" />;

  if (!res.content) {
    return (
      <main className="mx-auto max-w-2xl space-y-2 p-6">
        <h1>Bonjour{res.firstName ? ` ${res.firstName}` : ""}</h1>
        <p className="text-muted-foreground">
          L’espace de ce module n’est pas encore publié. Revenez bientôt.
        </p>
      </main>
    );
  }

  const data: EspaceData = {
    token,
    base: `/espace/${token}`,
    firstName: res.firstName,
    frise: res.content.frise,
    espace: res.content.espace,
    results: res.results,
    publishedAt: res.content.publishedAt,
    deposits: undefined,
  };
  // État des dépôts (heure serveur) pour les évaluations rendues dans Marelle.
  if (data.espace && ["accueil", "evaluation"].includes(section ?? "accueil")) {
    const deposits: NonNullable<EspaceData["deposits"]> = {};
    // Toutes les lectures en parallèle : une par une, la page prenait plusieurs secondes.
    const [followUp] = await Promise.all([
      followUpForToken(
        token,
        data.espace.evaluations.map((e) => e.id),
      ),
      Promise.all(
        data.espace.evaluations
          .filter((ev) => ev.id && ev.submit.mode === "app")
          .map(async (ev) => {
            const st = await getDeposit(token, ev.id);
            if (st.submittedAt) deposits[ev.id] = { at: st.submittedAt, late: st.lateMinutes };
          }),
      ),
    ]);
    data.deposits = deposits;
    data.followUp = followUp;
  }
  // Bandeau du QCM lu en direct : un QCM publié apparaît sans attendre la mise à jour de
  // l'espace, seulement pour les personnes qui ont encore à le passer.
  if (data.espace && slug.length === 0) {
    const live = await liveQuizForToken(token);
    data.espace = {
      ...data.espace,
      quiz: live
        ? { title: live.title, closesAt: live.closesAt, url: data.espace.quiz?.url ?? null }
        : null,
    };
    data.quizMakeupPlanned = !!live?.makeupPlanned;
  }
  if (slug[0] === "notes") data.appreciation = await publishedAppreciationForToken(token);
  const number = Number(arg);

  let current: EspaceSection;
  let body: React.ReactNode;
  if (slug.length === 0) {
    current = "accueil";
    // Même questionnaire que le lien envoyé à la classe : rien ne dit qui répond.
    const feedback = await studentFeedbackPath(token);
    body = (
      <>
        <AccueilView data={data} />
        {feedback ? (
          <section aria-labelledby="avis" className="bg-card mt-6 space-y-2 rounded-xl border p-5">
            <h2 id="avis" className="text-sm font-semibold">
              Ton avis sur le module
            </h2>
            <p className="text-muted-foreground text-sm">
              5 minutes, aucun lien avec ta note. Ton nom n’est jamais enregistré.
            </p>
            <a
              href={feedback}
              rel="noreferrer"
              className="bg-primary text-primary-foreground inline-flex min-h-11 items-center rounded-xl px-4 font-semibold"
            >
              Donner ton avis (anonyme)
            </a>
          </section>
        ) : null}
      </>
    );
  } else if (section === "documents" && slug.length === 1) {
    current = "documents";
    body = <DocumentsView data={data} />;
  } else if (section === "projet" && slug.length === 1) {
    current = "projet";
    body = data.espace ? <ProjetView espace={data.espace} /> : <Empty title="Projet" text="" />;
  } else if (section === "evaluation" && slug.length === 1) {
    current = "evaluation";
    body = <EvaluationsListView data={data} />;
  } else if (section === "evaluation" && slug.length === 2 && Number.isInteger(number)) {
    current = "evaluation";
    const ev = data.espace?.evaluations[number - 1];
    let deposit: React.ReactNode = null;
    const followUp = ev?.id ? data.followUp?.[ev.id] : undefined;
    if (ev && ev.id && ev.submit.mode === "app") {
      const due =
        ev.date ??
        (ev.sessionNumber
          ? (data.frise.sessions.find((s) => s.number === ev.sessionNumber)?.date ?? null)
          : null);
      deposit = (
        <DepositBox
          token={token}
          assessmentId={ev.id}
          accepts={ev.submit.accepts}
          initial={await getDeposit(token, ev.id)}
          deadlineLabel={dueLabel(due, ev.time)}
          flexible={ev.flexible}
        />
      );
    }
    // Point d’étape : le retour publié de Marie d’abord, puis les documents reçus et le dépôt.
    const review = ev?.id ? await loadPublishedReview(token, ev.id) : null;
    let feedback: React.ReactNode = null;
    if (review || followUp?.items.length) {
      const received = (
        <FollowUpItems
          items={followUp?.items ?? []}
          fileHref={(it) => `${data.base}/depot/${ev!.id}/${it.id}`}
        />
      );
      if (review) {
        // Retour terminé : le dépôt est fermé, la zone de dépôt n’apporte plus rien.
        const closed = !!ev?.id && !!(await getDeposit(token, ev.id)).closed;
        feedback = (
          <>
            <ReviewFeedback review={review} />
            {received}
          </>
        );
        if (closed) deposit = null;
      } else {
        deposit = (
          <>
            {received}
            {deposit}
          </>
        );
      }
    }
    body = (
      <EvaluationView
        data={data}
        index={number - 1}
        deposit={deposit}
        feedback={feedback}
        canDeposit={!!deposit && !!ev?.id && ev.submit.mode === "app" && !feedback}
      />
    );
  } else if (section === "cours" && slug.length === 2 && Number.isInteger(number)) {
    // Ancienne adresse d'une séance : on ouvre sa première fiche.
    redirect(`/espace/${token}/cours/${number}/1`);
  } else if (section === "cours" && slug.length <= 3) {
    current = "cours";
    const fiche = Number(slug[2]);
    if (slug.length === 1) {
      body = <CoursListView data={data} />;
    } else if (Number.isInteger(number) && Number.isInteger(fiche)) {
      body = <CoursFicheView data={data} session={number} index={fiche} />;
    } else {
      notFound();
    }
  } else if (section === "notes" && slug.length === 1) {
    current = "notes";
    body = <NotesView data={data} />;
  } else {
    notFound();
  }

  return (
    <EspaceLayout data={data} current={current}>
      {body}
    </EspaceLayout>
  );
}
