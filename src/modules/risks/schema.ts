import { z } from "zod";
import { RISK_FACTOR_LABELS, RISK_STATUS_LABELS } from "@/config/enums";

const factors = Object.keys(RISK_FACTOR_LABELS) as [string, ...string[]];
const statuses = Object.keys(RISK_STATUS_LABELS) as [string, ...string[]];

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(
  emptyToUndefined,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").optional()
);

const optionalId = z.preprocess(emptyToUndefined, z.string().cuid().optional());

export const riskFormSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  title: z.string().trim().min(1, "Title is required").max(300),
  description: optionalText(2000),
  ownerId: optionalId,
  probability: z.enum(factors),
  impact: z.enum(factors),
  mitigation: optionalText(2000),
  targetDate: optionalDate,
  status: z.enum(statuses),
});

export type RiskFormInput = z.infer<typeof riskFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
