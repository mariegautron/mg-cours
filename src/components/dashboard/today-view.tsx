import Link from "next/link";
import { ChevronRight, ExternalLink, Play } from "lucide-react";

import { Status } from "@/components/dashboard/pill";
import { EmptyState } from "@/components/empty-state";
import { ModuleTag } from "@/components/modules/module-marks";
import { Button } from "@/components/ui/button";
import type { DashboardDay, WeekItem } from "@/lib/dashboard/assemble";
import type { DashboardData } from "@/lib/dashboard/page-data";
import { sessionPrimaryAction } from "@/lib/dashboard/primary-action";
import { sessionReadiness } from "@/lib/dashboard/readiness";
import type { TodoItem } from "@/lib/dashboard/todo";
import { daysBetween } from "@/lib/dashboard/week";
import { formatTimeRange } from "@/lib/modules/course-duration";
import { sessionHeading, seeOthers } from "@/lib/plural";
import { cn } from "@/lib/utils";

const CARD = "bg-card min-w-0 rounded-xl border";
const SHOWN_TODOS = 5;

const dayFmt = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    ...options,
    timeZone: "Europe/Paris",
  });

function CardTitle({
  id,
  title,
  detail,
  children,
}: {
  id: string;
  title: string;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3 pb-1">
      <h2 id={id} className="text-sm font-semibold">
        {title}{" "}
        <span className="text-muted-foreground-2 text-[0.8125rem] font-normal">{detail}</span>
      </h2>
      <span className="ml-auto">{children}</span>
    </div>
  );
}

export function NextSessionCard({
  hero,
  today,
  now,
}: {
  hero: NonNullable<DashboardData["hero"]>;
  today: string;
  now: string;
}) {
  const { session, prep, isToday } = hero;
  const date = session.session_date ?? today;
  const days = daysBetween(today, date);
  const primary = sessionPrimaryAction({
    moduleId: session.module.id,
    courseId: session.id,
    isToday,
    endTime: session.end_time,
    now,
  });
  const start = `/modules/${session.module.id}/courses/${session.id}/start`;
  return (
    <section
      aria-labelledby="next-session"
      className={cn(CARD, "card-featured flex flex-wrap gap-5 px-5 py-4")}
    >
      <p className="flex min-w-24 flex-col justify-center pr-4.5 sm:border-r">
        <span className="title-display text-primary text-[2.125rem] leading-none tracking-[-0.02em]">
          {isToday ? "aujourd’hui" : days === 1 ? "demain" : `J-${days}`}
        </span>
        <span className="text-muted-foreground text-[0.8125rem]">
          {dayFmt(date, { weekday: "short", day: "numeric", month: "short" })}
          {formatTimeRange(session.start_time, session.end_time)
            ? ` · ${formatTimeRange(session.start_time, session.end_time)}`
            : ""}
        </span>
      </p>
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-xs">
          {isToday ? "Séance du jour" : "Prochaine séance"} · {session.module.name} ·{" "}
          {prep.studentCount} étudiant·e{prep.studentCount > 1 ? "s" : ""}
        </p>
        <h2 id="next-session" className="title-display my-1 text-[1.3125rem] leading-tight">
          {sessionHeading(session.position, session.title)}
        </h2>
        <ul className="mb-3 flex flex-wrap gap-1.5">
          {sessionReadiness(prep.readiness).items.map((item) => (
            <li key={item.key}>
              <Status state={item.ok ? "ready" : "todo"}>{item.title}</Status>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" data-action={primary.id}>
            <Link href={primary.href}>
              {primary.id === "t-start" ? <Play aria-hidden /> : null}
              {primary.label}
            </Link>
          </Button>
          {primary.id === "t-start" ? (
            <Button asChild variant="secondary" data-action="t-edusign">
              <a
                href="https://edusign.app/professor/home"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink aria-hidden />
                Ouvrir Edusign<span className="sr-only"> (nouvel onglet)</span>
              </a>
            </Button>
          ) : primary.id === "t-reopen" ? (
            <Button asChild variant="secondary" data-action="t-start">
              <Link href={start}>Ouvrir la séance</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function NoSessionCard({ hasModules }: { hasModules: boolean }) {
  return (
    <section aria-label="Prochaine séance" className={CARD}>
      {hasModules ? (
        <EmptyState
          compact
          title="Pas de cours prévu bientôt"
          description="Profite-en pour préparer le prochain module."
        />
      ) : (
        <EmptyState
          title="Pas encore de module"
          description="Bienvenue. Crée ton premier module à partir de la fiche de l’école."
          actions={[{ label: "Créer un module", href: "/modules/new" }]}
        />
      )}
    </section>
  );
}

function WeekEntry({ item }: { item: WeekItem }) {
  return (
    <li>
      <Link
        href={item.href}
        className={cn(
          "bg-inset-card hover:bg-row-hover text-foreground mt-1.5 block min-h-11 rounded-lg border px-2 py-1.5 text-xs break-words",
          item.dashed && "border-dashed",
        )}
      >
        <ModuleTag name={item.moduleName} /> {item.title}
        {item.detail ? <span className="text-muted-foreground-2 block">{item.detail}</span> : null}
      </Link>
    </li>
  );
}

export function WeekTile({ days, nextWeek }: { days: DashboardDay[]; nextWeek: boolean }) {
  const all = days.flatMap((d) => d.items);
  const assessments = all.filter((i) => i.dashed).length;
  const sessions = all.length - assessments;
  return (
    <section aria-labelledby="week" className={cn(CARD, "pb-3")}>
      <CardTitle
        id="week"
        title={nextWeek ? "La semaine prochaine" : "Cette semaine"}
        detail={[
          `${sessions} séance${sessions > 1 ? "s" : ""}`,
          assessments > 0 ? `${assessments} évaluation${assessments > 1 ? "s" : ""}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <ol className="space-y-2 px-4 pt-1.5">
        {days.map((d) => (
          <li
            key={d.date}
            aria-current={d.isToday ? "date" : undefined}
            className={cn(
              "min-w-0 border-t-2 pt-1.5",
              d.isToday ? "border-t-primary" : "border-t-track",
            )}
          >
            <h3
              className={cn(
                "text-xs font-normal capitalize",
                d.isToday ? "text-foreground" : "text-muted-foreground-2",
              )}
            >
              {dayFmt(d.date, { weekday: "short", day: "numeric" })}
              {d.isToday ? <span className="sr-only"> (aujourd’hui)</span> : null}
            </h3>
            {d.items.length > 0 ? (
              <ul>
                {d.items.map((item) => (
                  <WeekEntry key={item.key} item={item} />
                ))}
              </ul>
            ) : (
              <span className="sr-only">Rien de prévu</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function TodoRow({ todo }: { todo: TodoItem }) {
  return (
    <li className="border-hairline border-t first:border-t-0">
      <Link
        href={todo.href}
        data-action={
          todo.kind === "resume"
            ? "t-resume"
            : todo.kind === "session_close"
              ? "t-reopen"
              : todo.kind === "school_topics"
                ? "t-topics"
                : undefined
        }
        className="hover:bg-row-hover flex min-h-11 items-center gap-2.5 px-4 py-2"
      >
        {todo.moduleName ? <ModuleTag name={todo.moduleName} /> : null}
        <span className="min-w-0 flex-1 truncate" title={`${todo.title} · ${todo.detail}`}>
          {todo.title} <span className="text-muted-foreground-2">· {todo.detail}</span>
        </span>
        <span className="text-row-action flex shrink-0 items-center font-medium">
          {todo.action ?? "Ouvrir"}
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </Link>
    </li>
  );
}

export function TodoTile({ todos }: { todos: TodoItem[] }) {
  // Une évaluation proche à compléter reste visible sans déplier, même derrière d'autres tâches.
  const pinned = (t: TodoItem, i: number) => i < SHOWN_TODOS || t.kind === "assessment_prep";
  const shown = todos.filter(pinned);
  const rest = todos.filter((t, i) => !pinned(t, i));
  return (
    <section aria-labelledby="todo" className={cn(CARD, "overflow-hidden")}>
      <CardTitle id="todo" title="À faire" detail={String(todos.length)} />
      {todos.length === 0 ? (
        <EmptyState
          compact
          title="Rien d’urgent"
          description="Tout est à jour. Profite-en pour préparer le prochain module."
        />
      ) : (
        <ol>
          {shown.map((t) => (
            <TodoRow key={t.key} todo={t} />
          ))}
        </ol>
      )}
      {rest.length > 0 ? (
        <details className="border-hairline border-t">
          <summary className="text-muted-foreground min-h-11 cursor-pointer px-4 py-2.5 font-medium">
            {seeOthers(rest.length)}
          </summary>
          <ol>
            {rest.map((t) => (
              <TodoRow key={t.key} todo={t} />
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}
