import { z } from "zod";
import { SEMAPHORE_LABELS } from "@/config/enums";

const semaphores = Object.keys(SEMAPHORE_LABELS) as [string, ...string[]];

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;
const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());
const optionalNumber = z.preprocess(
  emptyToUndefined,
  z.coerce.number().optional()
);
const optionalId = z.preprocess(emptyToUndefined, z.string().cuid().optional());

export const kpiFormSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  name: z.string().trim().min(1, "Name is required").max(200),
  currentValue: optionalNumber,
  targetValue: optionalNumber,
  unit: optionalText(50),
  frequency: optionalText(100),
  ownerId: optionalId,
  semaphore: z.enum(semaphores),
});

export type KpiFormInput = z.infer<typeof kpiFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
