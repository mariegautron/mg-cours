import { describe, expect, it } from "vitest";

import { SCHOOL_GRADE_TYPE } from "./module-notes";
import { coefficientColumns, isSchoolGrade, kindColumns, schoolCoefficientTooHigh } from "./rules";

describe("règles d'enregistrement d'une évaluation", () => {
  it("reconnaît une note de l'école par son type, ancien ou nouveau", () => {
    expect(isSchoolGrade({ kind: "school_grade" })).toBe(true);
    expect(isSchoolGrade({ type: ` ${SCHOOL_GRADE_TYPE} ` })).toBe(true);
    expect(isSchoolGrade({ type: "QCM" })).toBe(false);
  });

  it("n'impose un coefficient que pour une note de l'école, 20 au plus", () => {
    const school = { kind: "school_grade", coefficient: 3 };
    expect(coefficientColumns(school)).toEqual({ coefficient_override: 3 });
    expect(coefficientColumns({ kind: "oral", coefficient: 3 })).toEqual({
      coefficient_override: null,
    });
    expect(schoolCoefficientTooHigh({ ...school, coefficient: 20 })).toBe(false);
    expect(schoolCoefficientTooHigh({ ...school, coefficient: 21 })).toBe(true);
    expect(schoolCoefficientTooHigh({ kind: "oral", coefficient: 21 })).toBe(false);
  });

  it("un QCM est toujours individuel, une note de l'école n'a pas de sujet", () => {
    expect(kindColumns({ isGroupGrade: true })).toEqual({});
    expect(kindColumns({ kind: "oral", isGroupGrade: true })).toEqual({ kind: "oral" });
    expect(kindColumns({ kind: "quiz", isGroupGrade: true })).toEqual({
      kind: "quiz",
      is_group_grade: false,
    });
    expect(kindColumns({ kind: "school_grade", isGroupGrade: false })).toMatchObject({
      prep_status: "provided",
    });
  });
});
