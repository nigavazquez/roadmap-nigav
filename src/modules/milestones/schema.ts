import { z } from "zod";
import { MILESTONE_STATUS_LABELS } from "@/config/enums";

const statuses = Object.keys(MILESTONE_STATUS_LABELS) as [string, ...string[]];

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;
const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());
const optionalDate = z.preprocess(
  emptyToUndefined,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").optional()
);
const optionalId = z.preprocess(emptyToUndefined, z.string().cuid().optional());

export const milestoneFormSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  name: z.string().trim().min(1, "Name is required").max(200),
  description: optionalText(2000),
  targetDate: optionalDate,
  ownerId: optionalId,
  status: z.enum(statuses),
});

export type MilestoneFormInput = z.infer<typeof milestoneFormSchema>;

export const deliverableFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(300),
  evidenceUrl: z.preprocess(
    emptyToUndefined,
    z.string().url("Invalid URL").max(1000).optional()
  ),
});

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
