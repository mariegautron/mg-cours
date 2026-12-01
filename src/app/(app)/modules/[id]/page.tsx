import { frDate } from "@/lib/fr-time";
import { getAppreciationProgress } from "@/lib/appreciations/queries";
import { isOutlineSent } from "@/lib/modules/outline-sent";
import type { Metadata } from "next";
import { loadRoster } from "@/lib/students/enrollment";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyPlus, Pencil } from "lucide-react";

import { Pill } from "@/components/dashboard/pill";
import { PhaseSteps } from "@/components/modules/phase-steps";
import { SchoolTopicsCard } from "@/components/modules/school-topics-card";
import { listToCorrect } from "@/lib/dashboard/overview-queries";
import { modulePhase, phaseFromParam, PREPARE_STEP_KEYS, stepsFor } from "@/lib/modules/phases";
import { listUpcomingAssessments } from "@/lib/assessments/day-j-queries";
import { daysBetween } from "@/lib/dashboard/todo";
import { timeInParis } from "@/lib/dashboard/today";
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
import { DeleteModuleDialog } from "@/components/modules/delete-module-dialog";
import { OpenInWindowButton } from "@/components/present/open-in-window-button";
import { PageHeader } from "@/components/ui/page-header";
import { SessionStrip } from "@/components/modules/session-strip";
import { Button } from "@/components/ui/button";
import { KpiBand } from "@/components/ui/kpi-band";
import { MainSideLayout } from "@/components/ui/layouts";
import { UrgentBand, type UrgentItem } from "@/components/ui/urgent-band";
import { formatNumber } from "@/lib/format";
import { formatDuration } from "@/lib/modules/course-duration";
import { hoursPlan } from "@/lib/modules/session-plan";
import { moduleUrgencies, soonSessionAction, urgentButtons } from "@/lib/modules/urgency";
import { HiddenFromTodayToggle } from "@/components/modules/hidden-from-today-toggle";
import { isHiddenFromToday } from "@/lib/dashboard/module-labels";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const mod = await getModule(id);
  return { title: mod?.name ?? "Module" };
}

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
    <section aria-labelledby={id} className="bg-card rounded-xl border p-4">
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
  const members = new Set(groups.flatMap((g) => g.members.map((m) => m.id)));
  // La moyenne de la classe n'est plus redite ici : elle est dans la page Évaluations du module.
  const retro = finishedView ? await getRetrospectiveNote(id) : null;
  const dueIn = trame.dueDate ? daysBetween(today, trame.dueDate.toISOString().slice(0, 10)) : null;
  // Seule la phase en cours est affichée (une ancienne adresse `?phase=` reste acceptée).
  const comingUp = [
    ...courses.flatMap((c, i) =>
      !closed && !c.completion && c.session_date && c.session_date >= today
        ? [
            {
              key: c.id,
              date: c.session_date,
              label: `Séance ${i + 1}`,
              href: `/modules/${id}/courses/${c.id}`,
            },
          ]
        : [],
    ),
    ...moduleEvals.map((e) => ({
      key: e.id,
      date: e.date.slice(0, 10),
      label: e.title,
      href: `/modules/${id}/assessments/${e.id}`,
    })),
    ...(trame.dueDate && dueIn !== null && dueIn >= 0 && trame.level !== "sent"
      ? [
          {
            key: "outline",
            date: trame.dueDate.toISOString().slice(0, 10),
            label: "Progression à envoyer",
            href: `/modules/${id}/outline`,
          },
        ]
      : []),
  ]
    .sort((x, y) => x.date.localeCompare(y.date))
    .slice(0, 3);
  const currentPhase = modulePhase({ today, closed, courses });
  const shownPhase = phaseFromParam(sp.phase) ?? currentPhase;
  // Avis des étudiant·es (phase Clôturer) : fait dès qu'une réponse est arrivée.
  const feedbackCount =
    shownPhase === "close"
      ? ((
          await (
            await createClient()
          )
            .from("module_feedback")
            .select("id", { count: "exact", head: true })
            .eq("module_id", id)
        ).count ?? 0)
      : 0;
  const toCorrect = (await listToCorrect(Number.MAX_SAFE_INTEGER)).filter((t) => t.moduleId === id);
  const urgencies = moduleUrgencies({
    moduleId: id,
    closed,
    today,
    outline: trame,
    toCorrect,
    courses,
  });
  const nextCourse = upcoming?.course ?? null;
  const offerFinish = !closed && currentPhase === "close";
  // Le bouton plein suit l'urgence ; les deux suivantes sont en secondaire.
  const buttons = urgentButtons(
    urgencies,
    soonSessionAction({ moduleId: id, today, now: timeInParis(), course: nextCourse }),
    offerFinish
      ? { id: "w-fin", label: "Terminer le module", href: `/modules/${id}/finish` }
      : null,
  );
  const hours = hoursPlan(courses, mod.total_hours);
  const current = toCorrect[0];
  const alerts: UrgentItem[] = [
    ...urgencies,
    ...(makeupsPending > 0 && !closed
      ? [
          {
            key: "makeups",
            level: "warn" as const,
            text: `${makeupsPending} rattrapage${makeupsPending > 1 ? "s" : ""} à organiser`,
            action: { id: "w-makeups", label: "Voir", href: `/modules/${id}/rattrapages` },
          },
        ]
      : []),
    ...(!mod.school_id
      ? [
          {
            key: "school",
            level: "warn" as const,
            text: "École non choisie",
            detail: "Règles par défaut : celles de Nantes Ynov Campus.",
            action: { id: "w-school", label: "Choisir l’école", href: `/modules/${id}/edit` },
          },
        ]
      : []),
    ...(ficheMessage
      ? [
          {
            key: "fiche",
            level: "warn" as const,
            text: "Fiche de l’école",
            detail: ficheMessage.text,
            action: {
              id: "w-fiche",
              label: "Voir les attendus",
              href: `/modules/${id}/expectations`,
            },
          },
        ]
      : []),
    ...(pendingCarry.length
      ? [
          {
            key: "carry",
            level: "warn" as const,
            text: `À reporter : ${pendingCarry.join(", ")}`,
            detail:
              "Aucune séance suivante. Ajoute une séance, puis place-les avec « Modifier la clôture ».",
            action: {
              id: "w-carry",
              label: "Ajouter une séance",
              href: `/modules/${id}/courses/new`,
            },
          },
        ]
      : []),
    ...(mod.archived_at
      ? [
          {
            key: "archived",
            level: "warn" as const,
            text: `Module archivé le ${frDate(mod.archived_at)}`,
            detail: "Tout reste consultable.",
            action: {
              id: "w-reopen",
              element: <ReopenModuleButton id={mod.id} name={mod.name} />,
            },
          },
        ]
      : []),
  ];
  // « Présenter le module » : avant et pendant la première séance.
  const beforeSecondSession = !closed && doneCourses === 0;
  const meta = [
    mod.school?.name ?? "École non renseignée",
    mod.level,
    mod.ycode ? `YCODE ${mod.ycode}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-5">
      <PageHeader
        title={mod.name}
        meta={
          <>
            {schoolYearOf(mod.year)} · {meta} · <strong>{mod.total_hours} h</strong> · notes prévues{" "}
            <strong>
              {planned.length} / {notes.requirement.total}
            </strong>
          </>
        }
        primary={buttons.primary}
        secondary={
          beforeSecondSession
            ? [
                buttons.secondary[0] ?? null,
                {
                  id: "w-present",
                  element: (
                    <OpenInWindowButton href={`/present/modules/${id}`} variant="secondary">
                      Présenter le module
                    </OpenInWindowButton>
                  ),
                },
              ]
            : [buttons.secondary[0] ?? null, buttons.secondary[1] ?? null]
        }
        more={[
          {
            id: "w-edit",
            label: "Modifier (nom, heures, tarif)",
            href: `/modules/${id}/edit`,
            icon: <Pencil aria-hidden />,
          },
          {
            id: "w-hide",
            element: <HiddenFromTodayToggle moduleId={id} hidden={isHiddenFromToday(mod)} />,
          },
          {
            id: "w-dup",
            label: "Dupliquer le module",
            href: `/modules/${id}/edit#dup-name`,
            icon: <CopyPlus aria-hidden />,
          },
          mod.finished_at && !mod.archived_at
            ? { id: "w-reopen", element: <ReopenModuleButton id={mod.id} name={mod.name} /> }
            : null,
          {
            id: "w-del",
            danger: true,
            element: <DeleteModuleDialog id={id} name={mod.name} variant="outline" />,
          },
        ]}
      />

      <UrgentBand items={alerts} />

      <MainSideLayout
        side={
          <>
            {finishedView ? (
              <Card id="consultable" title="Ce qui reste consultable">
                <p className="text-muted-foreground text-sm">
                  Notes, résultats publiés, observations, facture, fil rouge.
                </p>
              </Card>
            ) : (
              <Card id="avenir" title="À venir">
                {comingUp.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Rien de daté à venir.</p>
                ) : (
                  <ul className="divide-y text-sm">
                    {comingUp.map((e) => (
                      <li key={e.key} className="flex gap-3 py-2">
                        <span className="text-muted-foreground w-16 shrink-0">
                          {frDate(`${e.date}T12:00:00`, { day: "numeric", month: "short" })}
                        </span>
                        <Link href={e.href} className="min-w-0 hover:underline">
                          {e.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
            <SchoolTopicsCard
              moduleId={mod.id}
              initial={(mod as { school_topics?: string | null }).school_topics ?? ""}
            />
          </>
        }
      >
        {finishedView ? (
          <>
            <Card id="bilan" title="Le bilan">
              <div className="grid gap-2.5 sm:grid-cols-3">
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
              <p
                className={retro ? "text-sm whitespace-pre-wrap" : "text-muted-foreground text-sm"}
              >
                {retro ??
                  (mod.finished_at
                    ? "Rien d’écrit. Ton retour s’écrit sur la page « Terminer le module »."
                    : "Ce que tu retiens de ce module, à écrire sur la page « Terminer le module ».")}
              </p>
            </Card>
          </>
        ) : (
          <KpiBand
            label="Chiffres du module"
            items={[
              {
                label: "heures placées",
                value: `${formatNumber(hours.planned)} / ${mod.total_hours} h`,
              },
              {
                label: doneCourses > 1 ? "séances faites" : "séance faite",
                value: `${doneCourses} / ${courses.length}`,
              },
              current
                ? {
                    label: `${current.ungraded ? "retours faits" : "copies corrigées"} · ${current.name}`,
                    value: `${current.total - current.remaining} / ${current.total}`,
                  }
                : { label: "copie à corriger", value: "0" },
              {
                label: upcoming?.isToday ? "prochaine séance" : "avant la prochaine séance",
                value: !upcoming
                  ? "–"
                  : upcoming.isToday
                    ? "Aujourd’hui"
                    : `${daysBetween(today, upcoming.course.session_date!)} j`,
              },
            ]}
          />
        )}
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
        ) : null}
        {courses.length > 0 ? (
          <Card id="frise-seances" title="Les séances du module">
            <SessionStrip moduleId={id} courses={courses} assessments={assessments} today={today} />
            {hours.missing > 0 || hours.extra > 0 ? (
              <div className="border-status-todo/40 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-sm">
                <p>
                  <strong className="text-status-todo-fg">
                    {hours.missing > 0
                      ? `Il manque ${formatDuration(hours.missing)}`
                      : `${formatDuration(hours.extra)} de trop`}
                  </strong>{" "}
                  sur les {mod.total_hours} h du module
                </p>
                <Button asChild variant="secondary" data-action="w-hours">
                  <Link
                    href={
                      hours.missing > 0 ? `/modules/${id}/courses/new` : `/modules/${id}/courses`
                    }
                  >
                    {hours.missing > 0 ? "Ajouter une séance" : "Voir les séances"}
                  </Link>
                </Button>
              </div>
            ) : null}
          </Card>
        ) : null}
      </MainSideLayout>
    </div>
  );
}
