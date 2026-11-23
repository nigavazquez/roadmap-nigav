import { z } from "zod";
import { ADHOC_STATUS_LABELS, PRIORITY_LABELS } from "@/config/enums";

const statuses = Object.keys(ADHOC_STATUS_LABELS) as [string, ...string[]];
const priorities = Object.keys(PRIORITY_LABELS) as [string, ...string[]];

const emptyToUndefined = (v: unknown) => (v === "" || v == null ? undefined : v);
const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());
const optionalDate = z.preprocess(
  emptyToUndefined,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").optional()
);
const optionalId = z.preprocess(emptyToUndefined, z.string().cuid().optional());
const optionalHours = z.preprocess(
  emptyToUndefined,
  z.coerce.number().min(0, "Must be 0 or more").max(100000).optional()
);

export const adHocFormSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: optionalText(2000),
  requestedBy: optionalText(200),
  projectId: optionalId,
  ownerId: optionalId,
  priority: z.enum(priorities),
  status: z.enum(statuses),
  impact: optionalText(1000),
  estimatedHours: optionalHours,
  requestedAt: optionalDate,
  dueDate: optionalDate,
});

export type AdHocFormInput = z.infer<typeof adHocFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
