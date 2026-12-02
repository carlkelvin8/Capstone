import { z } from "zod";

export const auditActionSchema = z.object({
  actorId: z.string().uuid().nullable(),
  action: z.string().min(2).max(120),
  resourceType: z.string().min(2).max(80),
  resourceId: z.string().max(120).nullable().optional(),
  metadata: z.record(z.unknown()).default({}),
});

export const auditFilterSchema = z.object({
  limit: z.number().int().min(1).max(200).default(50),
  action: z.string().optional(),
});

export type AuditActionInput = z.infer<typeof auditActionSchema>;
export type AuditFilterInput = z.infer<typeof auditFilterSchema>;
