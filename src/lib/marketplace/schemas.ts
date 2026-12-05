import { z } from "zod";

export const createServiceRequestSchema = z.object({
  categoryId: z.uuid(),
  cityId: z.uuid(),
  description: z.string().trim().min(10).max(5000),
  requestedTimeframe: z.enum(["urgent", "within_7_days", "within_15_days", "within_30_days", "undecided"]),
  serviceContext: z.string().trim().max(500).optional(),
  postalCode: z.string().regex(/^\d{5}-?\d{3}$/),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  street: z.string().trim().max(200).optional(),
  streetNumber: z.string().trim().max(40).optional(),
  complement: z.string().trim().max(100).optional(),
  neighborhood: z.string().trim().max(120).optional()
});
