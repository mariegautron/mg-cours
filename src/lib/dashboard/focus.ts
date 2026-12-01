/**
 * Aujourd'hui, tous modules confondus : les retards en tête, la tâche la plus urgente en bouton
 * plein, et une seule liste « À faire » (copies et retours compris). Fonction pure.
 */
import type { UrgentItem } from "@/components/ui/urgent-band";
import type { ToCorrect } from "@/lib/dashboard/overview-queries";
import { soonSessionAction, type UrgentAction } from "@/lib/modules/urgency";
import type { TodoItem } from "./todo";

export interface FocusInput {
  today: string;
  now: string;
  todos: TodoItem[];
  toCorrect: ToCorrect[];
  hero: {
    session: {
      id: string;
      session_date: string | null;
      end_time: string | null;
      module: { id: string };
    };
  } | null;
}

/** En retard : une étape du module à l'échéance dépassée, ou une séance passée à clôturer. */
const isLate = (t: TodoItem) =>
  t.urgency < 0 && (t.kind === "module_step" || t.kind === "session_close");

export function todayFocus(data: FocusInput): {
  late: UrgentItem[];
  todos: TodoItem[];
  primary: UrgentAction | null;
  urgent: boolean;
} {
  // L'échéance dépassée passe avant la séance à clôturer.
  const lateTodos = data.todos
    .filter(isLate)
    .sort((a, b) => Number(a.kind === "session_close") - Number(b.kind === "session_close"));
  const late: UrgentItem[] = lateTodos.map((t) => ({
    key: t.key,
    level: t.kind === "module_step" ? "bad" : "warn",
    text: t.moduleName ? `${t.moduleName} : ${t.title}` : t.title,
    detail: t.detail,
    action: { id: "t-late", label: t.action ?? "Ouvrir", href: t.href },
  }));
  const copies: TodoItem[] = data.toCorrect.map((c) => {
    const noun = c.ungraded ? "retour" : "copie";
    const s = c.remaining > 1 ? "s" : "";
    return {
      key: `correct-${c.assessmentId}`,
      kind: "to_correct",
      title: c.name,
      detail: `${c.remaining} ${noun}${s} à ${c.ungraded ? "finir" : "corriger"}`,
      href: `/modules/${c.moduleId}/assessments/${c.assessmentId}/correct${c.nextCopyId ? `?copy=${c.nextCopyId}` : ""}`,
      urgency: 0,
      moduleName: c.moduleName,
      action: c.ungraded ? "Finir" : "Corriger",
    };
  });
  const soon = data.hero
    ? soonSessionAction({
        moduleId: data.hero.session.module.id,
        today: data.today,
        now: data.now,
        // La séance mise en avant n'est jamais clôturée.
        course: { ...data.hero.session, completion: null },
      })
    : null;
  const overdue = lateTodos.find((t) => t.kind === "module_step");
  const first = overdue ?? copies[0] ?? lateTodos[0];
  return {
    late,
    todos: [...copies, ...data.todos.filter((t) => !isLate(t))],
    primary: first
      ? {
          id: "t-first",
          label:
            first.kind === "to_correct"
              ? `${first.action} : ${first.title}`
              : (first.action ?? first.title),
          href: first.href,
        }
      : soon,
    urgent: late.length > 0 || copies.length > 0,
  };
}
