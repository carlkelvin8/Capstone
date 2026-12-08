import { z } from "zod";

export const analyticsIdSchema = z.string().uuid();
export const analyticsPageSchema = z.coerce.number().int().min(1).max(2_147_483_647).catch(1);

export const progressFilterSchema = z.object({
  studentId: z.string().uuid().optional(),
  questId: z.string().uuid().optional(),
});

export const teacherProgressFilterSchema = z.object({
  gradeLevelId: z.string().uuid().optional().catch(undefined),
  subjectId: z.string().uuid().optional().catch(undefined),
  classroomId: z.string().uuid().optional().catch(undefined),
  assessmentId: z.string().uuid().optional().catch(undefined),
  q: z.string().trim().max(100).catch("").default(""),
  page: analyticsPageSchema.default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(15),
  activityPage: analyticsPageSchema.default(1),
});

export const teacherStudentDetailPageSchema = z.object({
  questPage: analyticsPageSchema.default(1),
  attemptPage: analyticsPageSchema.default(1),
});

export type ProgressFilterInput = z.infer<typeof progressFilterSchema>;
export type TeacherProgressFilterInput = z.infer<
  typeof teacherProgressFilterSchema
>;
