import { z } from "zod";

export const factorFormSchema = z.object({
  id: z.string().min(1),
  factor: z.coerce
    .number({ message: "Enter a factor" })
    .min(0.1, "A factor below 0.1 is not believable")
    .max(2, "A factor above 2 would mean it takes twice as long"),
  notes: z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.string().trim().max(500).optional()
  ),
});
export type FactorFormInput = z.infer<typeof factorFormSchema>;
