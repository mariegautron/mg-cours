import { describe, expect, it } from "vitest";

import { buildDays, buildTodoList, type Session } from "./assemble";
import { weekDays } from "./week";

const today = "2026-11-09";
const course: Session = {
  id: "c1",
  title: "Les estimations",
  position: 3,
  session_date: today,
  start_time: "09:00:00",
  end_time: "12:30:00",
  completion: null,
  module: { id: "m1", name: "Agile", archived_at: null },
};

describe("buildDays", () => {
  const build = (c: Session) => buildDays(weekDays(today, [c]).days, []);

  it("une séance du jour mène à « Faire cours », avec ses horaires", () => {
    expect(build(course)[0].items).toEqual([
      {
        key: "c1",
        moduleName: "Agile",
        title: "Séance 3 · Les estimations",
        detail: "09 h – 12 h 30",
        href: "/modules/m1/courses/c1/start",
        dashed: false,
      },
    ]);
  });

  it("une séance clôturée est « faite » et mène à sa page", () => {
    const [item] = build({ ...course, completion: "done" })[0].items;
    expect(item.detail).toBe("faite");
    expect(item.href).toBe("/modules/m1/courses/c1");
  });

  it("n'écrit pas deux fois « Séance 3 »", () => {
    expect(build({ ...course, title: "Séance 3" })[0].items[0].title).toBe("Séance 3");
  });

  it("range évaluations et rattrapages à leur jour", () => {
    const base = { title: "QCM", module_id: "m1", module: { name: "Agile" } };
    const days = buildDays(weekDays(today, []).days, [
      { ...base, id: "a1", date: "2026-11-10", makeup_of_id: null },
      { ...base, id: "a2", date: "2026-11-10", makeup_of_id: "a0" },
      { ...base, id: "a3", date: null, makeup_of_id: null },
    ]);
    expect(days[1].items.map((i) => i.detail)).toEqual(["évaluation", "rattrapage"]);
    expect(days.flatMap((d) => d.items)).toHaveLength(2);
  });
});

describe("buildTodoList", () => {
  const empty = {
    today,
    steps: [],
    coursesToday: [],
    coursesAfter: [],
    pastCourses: [],
    upcomingEvals: [],
    billing: [],
    activeIds: new Set(["m1"]),
    farPrep: null,
    schoolTopics: [],
    resume: null,
  };

  it("est vide quand il n'y a rien à faire", () => {
    expect(buildTodoList(empty)).toEqual([]);
  });

  it("propose de clôturer une séance passée, pas celle d'un module terminé", () => {
    const past = { ...course, session_date: "2026-11-06" };
    expect(buildTodoList({ ...empty, pastCourses: [past] }).map((t) => t.kind)).toEqual([
      "session_close",
    ]);
    expect(buildTodoList({ ...empty, pastCourses: [past], activeIds: new Set() })).toEqual([]);
  });

  it("annonce une première séance lointaine et les sujets à voir avec l'école", () => {
    const kinds = buildTodoList({
      ...empty,
      farPrep: { ...course, session_date: "2026-12-09" },
      schoolTopics: [{ id: "m1", name: "Agile" }],
    }).map((t) => t.kind);
    expect(kinds).toHaveLength(2);
    expect(kinds).toEqual(expect.arrayContaining(["session_prep", "school_topics"]));
  });
});
