import { describe, expect, it } from "vitest";
import { assertTeacherAccess } from "../auth";
import { teacherProfileUpdateSchema } from "../schemas";

describe("teacher module", () => {
  it("allows teacher and admin, rejects student", () => {
    expect(() => assertTeacherAccess("teacher")).not.toThrow();
    expect(() => assertTeacherAccess("admin")).not.toThrow();
    expect(() => assertTeacherAccess("student")).toThrow();
  });

  it("validates teacher profile updates", () => {
    expect(
      teacherProfileUpdateSchema.safeParse({ fullName: "Prof. Reyes" }).success
    ).toBe(true);
    expect(teacherProfileUpdateSchema.safeParse({ fullName: "A" }).success).toBe(
      false
    );
  });
});
