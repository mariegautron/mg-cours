import { describe, expect, it } from "vitest";

import { toExportCourses, type ExportCourseRow } from "./course-export";

const resource = (
  title: string,
  audience: "students" | "teacher",
  status: "ready" | "progress" = "ready",
) => ({
  title,
  status,
  description: null,
  content: `# ${title}`,
  url: null,
  audience,
});

describe("toExportCourses", () => {
  const rows: ExportCourseRow[] = [
    {
      title: "Cadrage",
      session_date: "2026-10-12",
      learning_objectives: ["Rédiger un dossier de cadrage"],
      material: null,
      course_resource: [
        { role: "secondary", resource: resource("Corrigé cartographie", "teacher") },
        { role: "secondary", resource: resource("Modèle de cadrage", "students") },
        { role: "primary", resource: resource("Dossier de cadrage", "students") },
        { role: "secondary", resource: null },
      ],
    },
  ];

  it("n'inclut jamais une ressource réservée à l'enseignante", () => {
    const [course] = toExportCourses(rows);
    expect(course.resources.map((r) => r.title)).toEqual([
      "Dossier de cadrage",
      "Modèle de cadrage",
    ]);
    expect(JSON.stringify(course)).not.toContain("Corrigé");
  });

  it("n'inclut jamais une ressource « à construire »", () => {
    const [course] = toExportCourses([
      {
        ...rows[0],
        course_resource: [
          { role: "primary", resource: resource("Brouillon de TP", "students", "progress") },
          { role: "secondary", resource: resource("Modèle de cadrage", "students") },
        ],
      },
    ]);
    expect(course.resources.map((r) => r.title)).toEqual(["Modèle de cadrage"]);
  });

  it("numérote les séances et n'expose pas le champ audience", () => {
    const [course] = toExportCourses(rows);
    expect(course.number).toBe(1);
    expect(course.resources[0]).not.toHaveProperty("audience");
  });

  it("retire corrigés, banques de questions et fiches « pour aller plus loin » destinés aux étudiant·es", () => {
    const [course] = toExportCourses([
      {
        ...rows[0],
        course_resource: [
          { role: "primary", resource: { ...resource("Cours", "students"), id: "a" } },
          {
            role: "secondary",
            resource: { ...resource("Exercice 1", "students"), id: "b", kind: "answer_key" },
          },
          { role: "secondary", resource: { ...resource("Corrigé du TP", "students"), id: "c" } },
          {
            role: "secondary",
            resource: { ...resource("QCM", "students"), id: "d", kind: "question_bank" },
          },
          {
            role: "secondary",
            resource: { ...resource("Scrum pour aller plus loin", "students"), id: "e" },
          },
        ],
      },
    ]);
    expect(course.resources.map((r) => r.title)).toEqual(["Cours"]);
  });

  it("suit les choix « Pour moi » de la séance et l'ordre du déroulé", () => {
    const [course] = toExportCourses(
      [
        {
          ...rows[0],
          id: "s1",
          hidden_keys: ["resource:b"],
          course_resource: [
            { role: "primary", resource: { ...resource("A", "students"), id: "a" } },
            { role: "secondary", resource: { ...resource("B", "students"), id: "b" } },
            { role: "secondary", resource: { ...resource("C", "students"), id: "c" } },
          ],
        },
      ],
      { orders: new Map([["s1", ["c", "b", "a"]]]) },
    );
    expect(course.resources.map((r) => r.title)).toEqual(["C", "A"]);
  });

  it("exports pour l'école : les corrigés après les fiches, même réservés à l'enseignante", () => {
    const [course] = toExportCourses(rows, { withAnswers: true });
    const last = course.resources.at(-1);
    expect(last?.title).toBe("Corrigé cartographie");
    expect(last?.answerKey).toBe(true);
    expect(course.resources.filter((r) => r.answerKey)).toHaveLength(1);
    expect(course.resources[0].answerKey).toBe(false);
  });
});
