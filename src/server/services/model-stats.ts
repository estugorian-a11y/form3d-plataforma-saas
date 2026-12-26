import { z } from "zod";

export const modelStatsSchema = z.object({
  /** Bounding box in millimetres. */
  size: z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()]),
  triangles: z.int().nonnegative(),
  parts: z.int().nonnegative(),
});
export type ModelStats = z.infer<typeof modelStatsSchema>;
