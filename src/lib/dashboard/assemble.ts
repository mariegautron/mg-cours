/**
 * Aujourd'hui : met en forme ce qui est déjà chargé (`page-data.ts`). Fonctions pures, sans base.
 */
import type { listUpcomingAssessments } from "@/lib/assessments/day-j-queries";
import { formatWhen, type pickResume } from "@/lib/dashboard/resume";
import type { TodayCourse } from "@/lib/dashboard/today";
import { buildTodos, pickTodos, type TodoItem, type TodoSources } from "@/lib/dashboard/todo";
import { daysBetween, type WeekDay } from "@/lib/dashboard/week";
import type { listBillingOverview } from "@/lib/invoice/queries";
import { invoiceProgress } from "@/lib/invoice/simple";

type UpcomingAssessment = Awaited<ReturnType<typeof listUpcomingAssessments>>[number];
type BillingRow = Awaited<ReturnType<typeof listBillingOverview>>[number];

export type Session = TodayCourse & { module: NonNullable<TodayCourse["module"]> };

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

/** Évaluation ou rattrapage daté, affiché dans la semaine. */
export interface DatedAssessment {
  id: string;
  title: string;
  date: string | null;
  module_id: string;
  makeup_of_id: string | null;
  module: { name: string };
}

const time = (t: string | null) => t?.slice(0, 5).replace(":", " h ").replace(" h 00", " h") ?? "";

/** Les jours de la semaine, avec leurs séances puis leurs évaluations. */
export function buildDays(
  days: readonly WeekDay<TodayCourse>[],
  assessments: readonly DatedAssessment[],
): DashboardDay[] {
  return days.map((d): DashboardDay => ({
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
      ...assessments
        .filter((a) => a.date?.slice(0, 10) === d.date)
        .map((a): WeekItem => ({
          key: a.id,
          moduleName: a.module.name,
          title: a.title,
          detail: a.makeup_of_id ? "rattrapage" : "évaluation",
          href: `/modules/${a.module_id}/assessments/${a.id}`,
          dashed: true,
        })),
    ],
  }));
}

/** « À faire », dans l’ordre d’affichage. */
export function buildTodoList(input: {
  today: string;
  steps: NonNullable<TodoSources["steps"]>;
  coursesToday: TodayCourse[];
  coursesAfter: TodayCourse[];
  pastCourses: TodayCourse[];
  upcomingEvals: readonly UpcomingAssessment[];
  billing: readonly BillingRow[];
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
