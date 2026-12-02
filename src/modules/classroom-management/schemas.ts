import { z } from "zod";

export const teacherClassFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "active", "archived"]).optional().default("active"),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(50).optional().default(10),
});

export const classStudentFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(50).optional().default(15),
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
