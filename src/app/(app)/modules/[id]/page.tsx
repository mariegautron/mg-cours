import { isSessionReady } from "@/lib/prep-status";
import { getAppreciationProgress } from "@/lib/appreciations/queries";
import { isOutlineSent } from "@/lib/modules/outline-sent";
import type { Metadata } from "next";
import { loadRoster } from "@/lib/students/enrollment";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Presentation } from "lucide-react";

import { Pill } from "@/components/dashboard/pill";
import { PhaseSteps } from "@/components/modules/phase-steps";
import { SchoolTopicsCard } from "@/components/modules/school-topics-card";
import { ChevronRight } from "lucide-react";
import { listToCorrect } from "@/lib/dashboard/overview-queries";
import { modulePhase, phaseFromParam, PREPARE_STEP_KEYS, stepsFor } from "@/lib/modules/phases";
import { listUpcomingAssessments } from "@/lib/assessments/day-j-queries";
import { daysBetween } from "@/lib/dashboard/todo";
import { formatSessionDay } from "@/lib/dashboard/today";
import { formatTimeRange } from "@/lib/modules/course-duration";
import { getExpectationCoverageView } from "@/lib/modules/expectation-coverage-queries";
import { createClient } from "@/lib/supabase/server";
import { getModuleCoverage } from "@/lib/modules/coverage-queries";
import { ficheNotice } from "@/lib/modules/fiche-import";
import { buildHero } from "@/lib/modules/hero";
import { isModuleShared } from "@/lib/modules/frise-queries";
import { buildJourney } from "@/lib/modules/journey";
import { parseCarryOver } from "@/lib/present/carry-over";
import { highlightedSession, todayInParis } from "@/lib/modules/next-session";
import {
  getModule,
  getModuleCourses,
  getModuleDocuments,
  getModuleExpectations,
  getRetainedResources,
} from "@/lib/modules/queries";
import { getRetrospectiveNote } from "@/lib/modules/retrospective-queries";
import { schoolYearOf } from "@/lib/modules/list-state";
import { isUngradedReview } from "@/lib/assessments/progress-review";
import { listModuleAssessments, moduleNoteProgress } from "@/lib/assessments/queries";
import { getInvoiceByModule, loadInvoiceContext } from "@/lib/invoice/queries";
import { getOutline } from "@/lib/outline/queries";
import { ReopenModuleButton } from "@/components/modules/reopen-module-button";
import { isPaid, isSent } from "@/lib/invoice/simple";
import { loadMakeupGroups } from "@/lib/assessments/makeup-queries";
import { listModuleGroups } from "@/lib/students/queries";
import { trameStatus } from "@/lib/ynov/trame";
import { DisclosureMenu } from "@/components/ui/disclosure-menu";
import { HiddenFromTodayToggle } from "@/components/modules/hidden-from-today-toggle";
import { isHiddenFromToday } from "@/lib/dashboard/module-labels";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const mod = await getModule(id);
  return { title: mod?.name ?? "Module" };
}

// Bouton secondaire commun (DA « Atelier », 32 px).

const BTN = buttonVariants({ variant: "secondary" });

const INVOICE_LABEL = {
  draft: "En préparation",
  ready: "Prête",
  sent: "Envoyée",
  paid: "Payée",
} as const;

function Card({
  id,
  title,
  children,
  aside,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="bg-card rounded-xl border p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2.5">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card rounded-xl border p-3.5">
      <span className="text-muted-foreground block text-[0.8125rem]">{label}</span>
      <b className="font-heading text-2xl">{value}</b>
    </div>
  );
}

export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fiche?: string; phase?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const ficheMessage = ficheNotice(sp.fiche);
  const [
    mod,
    courses,
    groups,
    documents,
    retained,
    expectations,
    assessments,
    outline,
    invoiceCtx,
    invoice,
  ] = await Promise.all([
    getModule(id),
    getModuleCourses(id),
    listModuleGroups(id),
    getModuleDocuments(id),
    getRetainedResources(id),
    getModuleExpectations(id),
    listModuleAssessments(id),
    getOutline(id),
    loadInvoiceContext(id),
    getInvoiceByModule(id),
  ]);
  if (!mod) notFound();

  const today = todayInParis();
  const notes = await moduleNoteProgress(id, mod.total_hours, assessments);
  const trame = trameStatus(
    mod.first_session_date,
    mod.iceberg_state,
    new Date(),
    isOutlineSent({ outline, documents, adminDocs: mod.admin_docs }),
  );
  const coverage = await getModuleCoverage(id, expectations, retained);
  const expCoverage = await getExpectationCoverageView(id);
  const shared = await isModuleShared(id);
  const appreciations = await getAppreciationProgress(id);
  const makeupRows = (await loadMakeupGroups(id)).flatMap((g) => g.rows);
  const makeupsPending = makeupRows.filter((r) => r.step !== "done").length;
  const journey = buildJourney({
    mod,
    courses,
    documents,
    expectations,
    coverage,
    outline,
    assessments,
    notes,
    trame,
    invoice,
    invoiceCtx,
    shared,
    appreciations,
    makeups: { pending: makeupsPending, total: makeupRows.length },
    roster: await loadRoster(id),
  });

  // Fiches « à reporter » d'une clôture sans séance suivante : à signaler jusqu'à ce qu'elles aient une place.
  const pendingCarry = courses.flatMap((c) =>
    parseCarryOver((c as { carried_over?: unknown }).carried_over)
      .carried.filter((e) => e.pending)
      .map((e) => e.title),
  );
  const closed = !!(mod.archived_at || mod.finished_at);
  const doneCourses = courses.filter(
    (c) => c.completion === "done" || c.completion === "partial",
  ).length;
  const readyCourses = courses.filter((c) => isSessionReady(c)).length;
  const firstDated = courses.find((c) => c.session_date) ?? courses[0] ?? null;
  const hero = buildHero({
    moduleId: mod.id,
    journey,
    firstSessionDate: firstDated?.session_date ?? mod.first_session_date,
    firstCourse: courses[0] ? { id: courses[0].id, position: 1 } : null,
    courses: { total: courses.length, done: doneCourses },
    closed,
  });
  const finishedView = hero?.kind === "finished";
  const upcoming = closed ? null : highlightedSession(courses, today);
  // Fiche du module : les évaluations des 60 prochains jours, dans « À venir » seulement (D14).
  const moduleEvals = await listUpcomingAssessments(today, 60, id);
  const planned = assessments.filter((a) => !a.makeup_of_id && !a.is_bonus && !isUngradedReview(a));
  const gridsReady = planned.filter((a) => a.grading_grid_id).length;
  const members = new Set(groups.flatMap((g) => g.members.map((m) => m.id)));
  // La moyenne de la classe n'est plus redite ici : elle est dans la page Évaluations du module.
  const retro = finishedView ? await getRetrospectiveNote(id) : null;
  const dueIn = trame.dueDate ? daysBetween(today, trame.dueDate.toISOString().slice(0, 10)) : null;
  // Phase du module (lot N4) : calculée, ou choisie dans le fil de phase (?phase=…).
  const currentPhase = modulePhase({ today, closed, courses });
  const shownPhase = phaseFromParam(sp.phase) ?? currentPhase;
  // Avis des étudiant·es (phase Clôturer) : fait dès qu'une réponse est arrivée.
  const feedbackCount =
    shownPhase === "close"
      ? (
          await (await createClient())
            .from("module_feedback")
            .select("id", { count: "exact", head: true })
            .eq("module_id", id)
        ).count ?? 0
      : 0;
  // « Cette semaine » (phase Enseigner) : seulement ce qui est à faire dans les 7 jours.
  const inWeek = (d: string | null) => !!d && d >= today && daysBetween(today, d) <= 7;
  const weekRows: { key: string; title: string; detail: string; action: string; href: string }[] =
    [];
  courses.forEach((c, i) => {
    if (c.completion || !c.session_date) return;
    if (c.session_date < today) {
      weekRows.push({
        key: `close-${c.id}`,
        title: `Clôturer la séance ${i + 1}`,
        detail: `${formatSessionDay(c.session_date)} · ${c.title}`,
        action: "Clôturer",
        href: `/modules/${id}/courses/${c.id}/close`,
      });
    } else if (inWeek(c.session_date)) {
      weekRows.push({
        key: `next-${c.id}`,
        title: `Séance ${i + 1} · ${formatSessionDay(c.session_date)}`,
        detail: `${c.title} · ${isSessionReady(c) ? "prête" : "à préparer"}`,
        action: c.session_date === today ? "Faire cours" : "Préparer",
        href:
          c.session_date === today
            ? `/modules/${id}/courses/${c.id}/start`
            : `/modules/${id}/courses/${c.id}`,
      });
    }
  });
  for (const t of (await listToCorrect(Number.MAX_SAFE_INTEGER)).filter((x) => x.moduleId === id)) {
    weekRows.push({
      key: `corr-${t.assessmentId}`,
      title: `Corriger : ${t.title}`,
      detail: `${t.remaining} copie${t.remaining > 1 ? "s" : ""} restante${t.remaining > 1 ? "s" : ""} sur ${t.total}`,
      action: "Corriger",
      href: `/modules/${id}/assessments/${t.assessmentId}/correct${t.nextCopyId ? `?copy=${t.nextCopyId}` : ""}`,
    });
  }
  if (makeupsPending > 0)
    weekRows.push({
      key: "makeups",
      title: "Rattrapages à organiser",
      detail: `${makeupsPending} à faire`,
      action: "Voir",
      href: `/modules/${id}/rattrapages`,
    });
  const meta = [
    mod.school?.name ?? "École non renseignée",
    mod.level,
    mod.ycode ? `YCODE ${mod.ycode}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground mb-1.5 text-[0.8125rem] font-medium">
            Module · {schoolYearOf(mod.year)}
          </p>
          <h1>{mod.name}</h1>
          <p className="text-muted-foreground mt-1.5">{meta}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Pill>{mod.total_hours} h</Pill>
          <Pill tone={notes.satisfied ? "ok" : "plain"}>
            Prévues {planned.length} / {notes.requirement.total} · Notées {notes.enteredTotal} /{" "}
            {notes.requirement.total}
          </Pill>
          <Link href={`/present/modules/${mod.id}`} className={BTN}>
            <Presentation aria-hidden className="mr-2 size-4" />
            Présenter le module
          </Link>
          <Link href={`/modules/${mod.id}/edit`} className={BTN}>
            <Pencil aria-hidden className="mr-2 size-4" />
            Modifier
          </Link>
          <DisclosureMenu label="Plus" srLabel="d’actions sur le module" panelClassName="right-0">
            <HiddenFromTodayToggle moduleId={mod.id} hidden={isHiddenFromToday(mod)} />
          </DisclosureMenu>
        </div>
      </header>

      {!mod.school_id ? (
        <p role="note" className="border-primary/50 bg-primary/10 rounded-xl border p-3 text-sm">
          École non choisie : règles par défaut appliquées (celles de Nantes Ynov Campus).{" "}
          <Link
            href={`/modules/${mod.id}/edit`}
            className="font-semibold underline underline-offset-2"
          >
            Choisir l’école
          </Link>
        </p>
      ) : null}

      {ficheMessage ? (
        <p
          role="status"
          className={
            ficheMessage.tone === "ok"
              ? "rounded-xl border p-3 text-sm"
              : "border-destructive/50 rounded-xl border p-3 text-sm"
          }
        >
          {ficheMessage.text}{" "}
          {ficheMessage.tone === "warn" ? (
            <Link href={`/modules/${mod.id}/expectations`} className="underline underline-offset-2">
              Ouvrir les attendus
            </Link>
          ) : null}
        </p>
      ) : null}

      {pendingCarry.length ? (
        <p role="status" className="rounded-xl border border-dashed p-3 text-sm">
          <strong>À reporter, en attente :</strong> {pendingCarry.join(", ")}. Il n’y a pas de
          séance suivante pour les accueillir.{" "}
          <Link href={`/modules/${mod.id}/courses/new`} className="underline underline-offset-2">
            Ajouter une séance
          </Link>
          , puis « Modifier la clôture » de la séance pour les y placer.
        </p>
      ) : null}

      {mod.archived_at ? (
        <div className="bg-muted flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3 text-sm">
          <p>
            <strong>Module archivé</strong> le{" "}
            {new Date(mod.archived_at).toLocaleDateString("fr-FR")} : il est dans « Terminés » et
            n’apparaît plus dans le tableau de bord. Tout reste consultable.
          </p>
          <ReopenModuleButton id={mod.id} name={mod.name} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-start gap-6 lg:flex-nowrap">
        <div className="min-w-0 flex-1 basis-full space-y-4 lg:basis-0">
          {/* Trois phases (lot N4) à la place de la liste de 13 étapes « Où j'en suis ». */}
          {shownPhase === "prepare" ? (
            <section aria-labelledby="phase-title" className="space-y-2">
              <h2 id="phase-title" className="text-sm font-semibold">
                Préparer le module
              </h2>
              {/* Contenu provisoire : Arnaud redéfinit cette liste. */}
              <PhaseSteps steps={stepsFor(journey.steps, PREPARE_STEP_KEYS)} label="Préparer" />
            </section>
          ) : shownPhase === "close" ? (
            <section aria-labelledby="phase-title" className="space-y-2">
              <h2 id="phase-title" className="text-sm font-semibold">
                Clôturer le module
              </h2>
              <PhaseSteps
                steps={[
                  ...stepsFor(journey.steps, ["appreciations"]),
                  {
                    key: "teach",
                    number: 0,
                    title: "Avis des étudiant·es",
                    state: feedbackCount > 0 ? "done" : "todo",
                    summary:
                      feedbackCount > 0
                        ? `${feedbackCount} réponse${feedbackCount > 1 ? "s" : ""}`
                        : "questionnaire de fin de module",
                    action: { label: "Voir les avis", href: `/modules/${id}/feedback` },
                    badge: "",
                  },
                  ...stepsFor(journey.steps, ["admin", "invoice", "finish"]),
                ]}
                label="Clôturer"
              />
            </section>
          ) : (
            <section aria-labelledby="phase-title" className="space-y-2">
              <h2 id="phase-title" className="text-sm font-semibold">
                Cette semaine
              </h2>
              {weekRows.length === 0 ? (
                <p className="text-muted-foreground bg-card rounded-xl border px-5 py-4 text-sm">
                  Rien à faire dans les 7 prochains jours.
                </p>
              ) : (
                <ul aria-label="Cette semaine" className="bg-card rounded-xl border px-5 py-2">
                  {weekRows.map((r) => (
                    <li key={r.key} className="border-t first:border-t-0">
                      <Link
                        href={r.href}
                        className="group hover:bg-muted/50 -mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-2.5"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium group-hover:underline">{r.title}</span>
                          <span className="text-muted-foreground block text-[0.8125rem]">
                            {r.detail}
                          </span>
                        </span>
                        <span className="text-muted-foreground text-[0.8125rem] font-medium">
                          {r.action}
                        </span>
                        <ChevronRight
                          aria-hidden
                          className="text-muted-foreground size-4 shrink-0"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <div className="w-full min-w-0 space-y-4 lg:w-96 lg:flex-none">
          <SchoolTopicsCard
            moduleId={mod.id}
            initial={(mod as { school_topics?: string | null }).school_topics ?? ""}
          />
          {finishedView ? (
            <>
              {mod.finished_at && !mod.archived_at ? (
                <ReopenModuleButton id={mod.id} name={mod.name} />
              ) : null}
              <Card id="bilan" title="Le bilan">
                <div className="grid grid-cols-2 gap-2.5">
                  <Stat label="Étudiant·es" value={String(members.size)} />
                  <Stat label="Heures faites" value={`${mod.total_hours} h`} />
                  <Stat
                    label="Facture"
                    value={
                      isPaid(mod.iceberg_state)
                        ? "Payée"
                        : isSent(mod.iceberg_state)
                          ? "Envoyée"
                          : invoice
                            ? INVOICE_LABEL[invoice.status]
                            : "À déposer"
                    }
                  />
                </div>
              </Card>
              <Card id="retour" title="Ce que tu as retenu" aside={<Pill tone="warn">Privé</Pill>}>
                {retro ? (
                  <p className="text-sm whitespace-pre-wrap">{retro}</p>
                ) : (
                  <p className="text-muted-foreground mb-3 text-sm">
                    {mod.finished_at
                      ? "Rien d’écrit. Ton retour s’écrit sur la page « Terminer le module »."
                      : "Ce que tu retiens de ce module, à écrire sur la page « Terminer le module »."}
                  </p>
                )}
                {hero?.offerFinish ? (
                  <Link href={`/modules/${mod.id}/finish`} className={BTN}>
                    Terminer le module
                  </Link>
                ) : null}
              </Card>
              <Card id="consultable" title="Ce qui reste consultable">
                <p className="text-muted-foreground text-sm">
                  Notes, résultats publiés, observations, facture, fil rouge.
                </p>
              </Card>
            </>
          ) : (
            <>
              {makeupsPending > 0 ? (
                <Card id="rattrapages" title="Rattrapages">
                  <p>
                    <strong>{makeupsPending} à faire</strong> : absences excusées à rattraper avant
                    les appréciations et l’envoi des notes.
                  </p>
                  <Link
                    href={`/modules/${id}/rattrapages`}
                    className="font-semibold underline underline-offset-2"
                  >
                    Voir les rattrapages
                  </Link>
                </Card>
              ) : null}
              <Card id="avenir" title="À venir">
                {upcoming ? (
                  <>
                    <p>
                      <strong>{formatSessionDay(upcoming.course.session_date!)}</strong>
                      {formatTimeRange(upcoming.course.start_time, upcoming.course.end_time)
                        ? `, ${formatTimeRange(upcoming.course.start_time, upcoming.course.end_time)}`
                        : ""}
                    </p>
                    <p className="text-muted-foreground mb-3">
                      Séance {upcoming.number} sur {courses.length}
                      {upcoming.isToday
                        ? " · aujourd’hui"
                        : ` · dans ${daysBetween(today, upcoming.course.session_date!)} jours`}
                    </p>
                  </>
                ) : (
                  <p className="text-muted-foreground mb-3">Aucune séance datée à venir.</p>
                )}
                {moduleEvals.length > 0 ? (
                  <>
                    <p>
                      <strong>Évaluations</strong>
                    </p>
                    <ul className="text-muted-foreground mb-3 text-sm">
                      {moduleEvals.map((a) => (
                        <li key={a.id}>
                          <Link
                            href={`/modules/${id}/assessments/${a.id}`}
                            className="text-foreground underline-offset-2 hover:underline"
                          >
                            {a.title}
                          </Link>{" "}
                          · {formatSessionDay(a.date)} · dans {daysBetween(today, a.date)} jours
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {trame.dueDate ? (
                  <>
                    <p>
                      <strong>Échéance de la progression</strong>
                    </p>
                    <p className="text-muted-foreground">
                      {trame.dueDate.toLocaleDateString("fr-FR")}
                      {trame.level === "sent" || dueIn === null
                        ? ""
                        : dueIn < 0
                          ? ` · dépassée de ${-dueIn} jour${-dueIn > 1 ? "s" : ""}`
                          : ` · dans ${dueIn} jour${dueIn > 1 ? "s" : ""}`}
                    </p>
                  </>
                ) : null}
              </Card>
              <Card id="chiffres" title="Le module en chiffres">
                <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2">
                  <dt className="text-muted-foreground">Séances prêtes</dt>
                  <dd>
                    <strong>
                      {readyCourses} / {courses.length}
                    </strong>
                  </dd>
                  <dt className="text-muted-foreground">Attendus couverts</dt>
                  <dd>
                    <strong>
                      {coverage.covered} / {coverage.total}
                    </strong>
                    <span className="text-muted-foreground block text-xs">
                      {expCoverage.summary.byCourse} par un cours ·{" "}
                      {expCoverage.summary.byAssessment} par une évaluation ·{" "}
                      {expCoverage.summary.byNone} par aucun
                    </span>
                    <Link
                      href={`/modules/${id}/expectations#couverture`}
                      className="text-primary text-xs underline underline-offset-2"
                    >
                      Voir la couverture
                    </Link>
                  </dd>
                  <dt className="text-muted-foreground">Grilles prêtes</dt>
                  <dd>
                    <strong>
                      {gridsReady} / {planned.length}
                    </strong>
                  </dd>
                  <dt className="text-muted-foreground">Groupes</dt>
                  <dd>
                    <strong>{groups.length}</strong>
                  </dd>
                </dl>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
