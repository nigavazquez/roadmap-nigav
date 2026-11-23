import { z } from "zod";

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;

export const phaseFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  description: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000).optional()
  ),
});

export type PhaseFormInput = z.infer<typeof phaseFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
