import { z } from "zod";
import { BLOCKER_STATUS_LABELS } from "@/config/enums";

const statuses = Object.keys(BLOCKER_STATUS_LABELS) as [string, ...string[]];

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;
const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());
const optionalDate = z.preprocess(
  emptyToUndefined,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").optional()
);
const optionalId = z.preprocess(emptyToUndefined, z.string().cuid().optional());

export const blockerFormSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  description: z.string().trim().min(1, "Description is required").max(2000),
  ownerId: optionalId,
  detectedAt: optionalDate,
  expectedResolutionAt: optionalDate,
  impact: optionalText(1000),
  status: z.enum(statuses),
});

export type BlockerFormInput = z.infer<typeof blockerFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
