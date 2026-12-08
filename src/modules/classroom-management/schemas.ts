import { z } from "zod";

export const teacherClassFilterSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.enum(["all", "active", "archived"]).catch("active"),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(5).max(50).catch(10),
});

export const classStudentFilterSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(5).max(50).catch(15),
});

export const teacherEnrollStudentSchema = z.object({
  classroomId: z.string().uuid(),
  studentId: z.string().uuid("Select a valid student."),
});

export const assignContentSchema = z.object({
  classroomId: z.string().uuid(),
  targetType: z.enum(["module", "quest", "assessment"]),
  targetId: z.string().uuid("Select a valid learning resource."),
});

export type TeacherClassFilterInput = z.infer<typeof teacherClassFilterSchema>;
export type ClassStudentFilterInput = z.infer<typeof classStudentFilterSchema>;
export type AssignContentInput = z.infer<typeof assignContentSchema>;
