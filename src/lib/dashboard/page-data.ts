import "server-only";

import { listUpcomingAssessments } from "@/lib/assessments/day-j-queries";
import { margotSentence, type Segment } from "@/lib/dashboard/margot";
import {
  dropHiddenModules,
  isHiddenFromToday,
  moduleLabels,
  relabelModules,
} from "@/lib/dashboard/module-labels";
import {
  listCourseProgress,
  listToCorrect,
  type ToCorrect,
} from "@/lib/dashboard/overview-queries";
import {
  getSessionPrep,
  listCoursesAfter,
  listCoursesBetween,
  listCoursesOn,
  listResumeCandidates,
  type SessionPrep,
} from "@/lib/dashboard/queries";
import { formatWhen, pickResume } from "@/lib/dashboard/resume";
import {
  nextSession,
  remainingSessions,
  timeInParis,
  todaySessions,
  type TodayCourse,
} from "@/lib/dashboard/today";
import { buildTodos, pickTodos, type TodoItem, type TodoSources } from "@/lib/dashboard/todo";
import { daysBetween, weekDays, weekRange } from "@/lib/dashboard/week";
import { listBillingOverview } from "@/lib/invoice/queries";
import { invoiceProgress } from "@/lib/invoice/simple";
import { isCurrentModule } from "@/lib/modules/current";
import { getModuleJourney } from "@/lib/modules/journey-queries";
import { todayInParis } from "@/lib/modules/next-session";
import { modulePhase, type ModulePhase } from "@/lib/modules/phases";
import { listModules } from "@/lib/modules/queries";
import { listOutlineSentModuleIds } from "@/lib/outline/queries";
import { getProfile } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { outlineAlerts } from "@/lib/ynov/trame";
import { displayFirstName } from "@/lib/ynov/teacher-name";

type Session = TodayCourse & { module: NonNullable<TodayCourse["module"]> };

export interface WeekItem {
  key: string;
  moduleName: string;
  title: string;
  detail: string;
  href: string;
  /** Évaluation ou rattrapage : contour pointillé. */
  dashed: boolean;
}

export interface DashboardDay {
  date: string;
  isToday: boolean;
  items: WeekItem[];
}

export interface DashboardModule {
  id: string;
  name: string;
  done: number;
  total: number;
  remaining: number;
  phase: ModulePhase;
}

export interface DashboardData {
  today: string;
  now: string;
  firstName: string;
  hasModules: boolean;
  /** Séance du jour pas encore faite, sinon la prochaine. */
  hero: { session: Session; prep: SessionPrep; isToday: boolean } | null;
  toCorrect: ToCorrect[];
  days: DashboardDay[];
  nextWeek: boolean;
  todos: TodoItem[];
  modules: DashboardModule[];
  margot: Segment[];
}

const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const time = (t: string | null) => t?.slice(0, 5).replace(":", " h ").replace(" h 00", " h") ?? "";

/** Évaluations et rattrapages datés d'une période, modules terminés exclus. */
async function listDatedAssessments(from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assessment")
    .select(
      "id, title, date, module_id, makeup_of_id, module:module_id(id, name, archived_at, finished_at)",
    )
    .gte("date", from)
    .lt("date", addDays(to, 1));
  if (error) throw error;
  return data.filter((a) => a.date && !a.module.archived_at && !a.module.finished_at);
}

/** Dates des séances de chaque module, pour sa phase. */
async function listModuleDates(moduleIds: readonly string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course")
    .select("module_id, session_date, completion")
    .in("module_id", [...moduleIds]);
  if (error) throw error;
  return data;
}

/** Tout ce qu'affiche Aujourd'hui, modules masqués retirés. */
export async function getDashboardData(): Promise<DashboardData> {
  const today = todayInParis();
  const now = timeInParis();
  const week = weekRange(today);
  const [
    allModules,
    billing,
    profile,
    coursesToday,
    coursesAfter,
    coursesWeek,
    pastCourses,
    resumeCandidates,
    progress,
    toCorrect,
    upcomingEvals,
    datedAssessments,
  ] = await Promise.all([
    listModules({ includeArchived: true }),
    listBillingOverview(),
    getProfile(),
    listCoursesOn(today),
    // Sans coupe serrée : les modules masqués sont retirés avant de couper.
    listCoursesAfter(today, 80),
    listCoursesBetween(week.from, week.to),
    listCoursesBetween(addDays(today, -14), addDays(today, -1)),
    listResumeCandidates(),
    listCourseProgress(),
    listToCorrect(Number.POSITIVE_INFINITY),
    listUpcomingAssessments(today, 14),
    listDatedAssessments(week.from, week.to),
  ]);

  // Modules masqués d'Aujourd'hui (modules de test…) : ils ne comptent nulle part sur cette page.
  const hidden = new Set(allModules.filter((m) => isHiddenFromToday(m)).map((m) => m.id));
  // Deux modules du même nom (copie d'une année sur l'autre) : l'année scolaire les distingue.
  const labels = moduleLabels(allModules);
  const clean = <T extends object>(items: T[]) =>
    relabelModules(dropHiddenModules(items, hidden), labels);
  for (const list of [
    billing,
    coursesToday,
    coursesAfter,
    coursesWeek,
    pastCourses,
    resumeCandidates,
    toCorrect,
    upcomingEvals,
    datedAssessments,
  ])
    clean<object>(list);
  const modules = allModules
    .filter((m) => !m.archived_at && !hidden.has(m.id))
    .map((m) => ({ ...m, name: labels.get(m.id) ?? m.name }));
  const active = modules.filter((m) => !m.finished_at);
  const activeIds = new Set(active.map((m) => m.id));

  // Une séance clôturée est faite : la carte principale montre la prochaine à faire.
  const open = todaySessions(coursesToday, today).filter((c) => !c.completion);
  const todaySession = remainingSessions(open, now)[0] ?? null;
  // « Prochaine séance » : un module déjà commencé, ou une séance dans les 7 jours. Un module plus
  // lointain à préparer passe dans « À faire ».
  const started = (moduleId: string) => (progress.get(moduleId)?.done ?? 0) > 0;
  const upcoming = todaySession
    ? null
    : nextSession(
        coursesAfter.filter(
          (c) =>
            !!c.module &&
            !!c.session_date &&
            (started(c.module.id) || daysBetween(today, c.session_date) <= 7),
        ),
        today,
      );
  const heroSession = todaySession ?? upcoming;
  const farFirst = todaySession ? null : nextSession(coursesAfter, today);
  const farPrep =
    farFirst && farFirst.id !== upcoming?.id && !started(farFirst.module.id) ? farFirst : null;

  const nextIn = new Map<string, number>();
  for (const c of coursesAfter)
    if (c.module && c.session_date)
      nextIn.set(
        c.module.id,
        Math.min(nextIn.get(c.module.id) ?? Infinity, daysBetween(today, c.session_date)),
      );
  // Même règle que les jetons de la barre du haut.
  const running = active.filter((m) =>
    isCurrentModule(m, progress.get(m.id) ?? { done: 0, total: 0 }, nextIn.get(m.id) ?? null),
  );

  const [heroPrep, steps, moduleDates] = await Promise.all([
    heroSession ? getSessionPrep(heroSession.module.id, heroSession.id) : null,
    loadSteps(active),
    listModuleDates(running.map((m) => m.id)),
  ]);

  const todos = buildTodoList({
    today,
    steps,
    coursesToday,
    coursesAfter,
    pastCourses,
    upcomingEvals,
    billing,
    activeIds,
    farPrep,
    schoolTopics: active.filter((m) => (m.school_topics ?? "").trim() !== ""),
    resume: pickResume(resumeCandidates),
  });

  const { days, nextWeek } = weekDays(
    today,
    coursesWeek.filter((c) => c.module && !c.module.archived_at),
  );
  const dashboardDays = days.map((d): DashboardDay => {
    const assessments = datedAssessments.filter((a) => a.date?.slice(0, 10) === d.date);
    return {
      date: d.date,
      isToday: d.isToday,
      items: [
        ...d.courses.flatMap((c): WeekItem[] =>
          c.module
            ? [
                {
                  key: c.id,
                  moduleName: c.module.name,
                  title: /^séance\s*\d+$/i.test(c.title.trim())
                    ? `Séance ${c.position}`
                    : `Séance ${c.position} · ${c.title}`,
                  detail: c.completion
                    ? "faite"
                    : [time(c.start_time), time(c.end_time)].filter(Boolean).join(" – "),
                  href: `/modules/${c.module.id}/courses/${c.id}${d.isToday && !c.completion ? "/start" : ""}`,
                  dashed: false,
                },
              ]
            : [],
        ),
        ...assessments.map((a): WeekItem => ({
          key: a.id,
          moduleName: a.module.name,
          title: a.title,
          detail: a.makeup_of_id ? "rattrapage" : "évaluation",
          href: `/modules/${a.module_id}/assessments/${a.id}`,
          dashed: true,
        })),
      ],
    };
  });

  const ahead = days.filter((d) => d.date >= today);
  const remainingOf = (moduleId: string) =>
    toCorrect.filter((c) => c.moduleId === moduleId).reduce((n, c) => n + c.remaining, 0);
  return {
    today,
    now,
    firstName: displayFirstName(profile?.legal_name) ?? "",
    hasModules: modules.length > 0,
    hero:
      heroSession && heroPrep
        ? { session: heroSession, prep: heroPrep, isToday: todaySession !== null }
        : null,
    toCorrect,
    days: dashboardDays,
    nextWeek,
    todos,
    modules: running.map((m) => ({
      id: m.id,
      name: m.name,
      done: progress.get(m.id)?.done ?? 0,
      total: progress.get(m.id)?.total ?? 0,
      remaining: remainingOf(m.id),
      phase: modulePhase({
        today,
        closed: false,
        courses: moduleDates.filter((c) => c.module_id === m.id),
      }),
    })),
    margot: margotSentence({
      sessions: ahead.reduce((n, d) => n + d.courses.filter((c) => !c.completion).length, 0),
      assessments: datedAssessments.filter((a) => (a.date ?? "").slice(0, 10) >= today).length,
      copies: toCorrect.reduce((n, c) => n + c.remaining, 0),
      nextWeek,
      firstTodo: todos[0]?.title ?? null,
    }),
  };
}

/** Étape courante de chaque module en cours ; l'échéance de la progression donne son urgence. */
async function loadSteps(
  modules: Awaited<ReturnType<typeof listModules>>,
): Promise<NonNullable<TodoSources["steps"]>> {
  const sentIds = await listOutlineSentModuleIds(modules);
  const alertDays = new Map(
    outlineAlerts(modules.map((m) => ({ ...m, outline_sent: sentIds.has(m.id) }))).map((a) => [
      a.module.id,
      a.daysUntilDue,
    ]),
  );
  const steps = await Promise.all(
    modules.map(async (m) => {
      const current = (await getModuleJourney(m.id))?.current;
      // « Faire cours » : la séance à préparer ou à clôturer le dit déjà, plus précisément.
      if (!current || current.key === "teach") return [];
      const isOutline = current.key === "send" || current.key === "outline";
      return [
        {
          module: { id: m.id, name: m.name },
          key: current.key,
          badge: current.badge,
          summary: current.summary,
          href: current.action.href,
          urgency: isOutline ? (alertDays.get(m.id) ?? 8) : 8,
        },
      ];
    }),
  );
  return steps.flat();
}

function buildTodoList(input: {
  today: string;
  steps: NonNullable<TodoSources["steps"]>;
  coursesToday: TodayCourse[];
  coursesAfter: TodayCourse[];
  pastCourses: TodayCourse[];
  upcomingEvals: Awaited<ReturnType<typeof listUpcomingAssessments>>;
  billing: Awaited<ReturnType<typeof listBillingOverview>>;
  activeIds: ReadonlySet<string>;
  farPrep: Session | null;
  schoolTopics: { id: string; name: string }[];
  resume: ReturnType<typeof pickResume>;
}): TodoItem[] {
  const { today, activeIds, farPrep, resume } = input;
  const todos = buildTodos({
    today,
    steps: input.steps,
    toClose: input.pastCourses.flatMap((c) =>
      !c.completion && c.module && activeIds.has(c.module.id) && c.session_date
        ? [{ id: c.id, position: c.position, session_date: c.session_date, module: c.module }]
        : [],
    ),
    upcomingCourses: [...input.coursesToday, ...input.coursesAfter].flatMap((c) =>
      c.module && !c.module.archived_at
        ? [{ ...c, prep_status: c.prep_status ?? "draft", module: c.module }]
        : [],
    ),
    assessments: input.upcomingEvals
      .filter((a) => a.missing.length > 0)
      .map((a) => ({ ...a, missingCount: a.missing.length })),
    // Facture : seulement pour un module terminé ; en cours, c'est une étape (« Facturer »).
    billing: input.billing
      .filter((b) => !activeIds.has(b.module.id))
      .flatMap<TodoSources["billing"][number]>((b) => {
        const state = invoiceProgress(b.module);
        if (state === "paid") return [];
        if (state === "sent") return [{ module: b.module, kind: "toCollect" }];
        // Marie facture hors de l'appli : les blocages de la facture électronique ne cachent rien.
        return [
          {
            module: b.module,
            kind: b.kind === "invoiced" && b.invoice.status === "ready" ? "toSend" : "ready",
          },
        ];
      }),
  });
  if (farPrep?.session_date) {
    const days = daysBetween(today, farPrep.session_date);
    todos.push({
      key: `far-prep-${farPrep.id}`,
      kind: "session_prep",
      title: `Préparer la séance ${farPrep.position}`,
      detail: `${farPrep.module.name} · dans ${days} jours`,
      href: `/modules/${farPrep.module.id}/courses/${farPrep.id}#deroule`,
      urgency: days,
      moduleName: farPrep.module.name,
      action: "Préparer",
    });
  }
  for (const m of input.schoolTopics)
    todos.push({
      key: `topics-${m.id}`,
      kind: "school_topics",
      title: "Sujets à voir avec l’école",
      detail: m.name,
      href: `/modules/${m.id}#school-topics`,
      urgency: 9,
      moduleName: m.name,
      action: "Ouvrir",
    });
  const sorted = pickTodos(todos, Number.POSITIVE_INFINITY);
  if (!resume) return sorted;
  const resumeItem: TodoItem = {
    key: "resume",
    kind: "resume",
    title: `Reprendre : ${resume.title}`,
    detail: `modifié ${formatWhen(resume.updatedAt)}`,
    href: resume.href,
    urgency: 0,
    moduleName: resume.context,
    action: "Reprendre",
  };
  // Une séance à clôturer passe avant « Reprendre », qui ouvre le reste de la liste.
  const closing = sorted.filter((t) => t.kind === "session_close");
  return [...closing, resumeItem, ...sorted.filter((t) => t.kind !== "session_close")];
}
