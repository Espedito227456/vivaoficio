import { z } from "zod";

export const creditAdjustmentSchema = z.object({
  professionalProfileId: z.uuid(),
  creditsDelta: z.number().int().min(-1000000).max(1000000).refine((value) => value !== 0),
  reason: z.string().trim().min(5).max(1000),
  idempotencyKey: z.string().trim().min(12).max(120)
});
