import { z } from "zod";
import { QUARTER_LABELS, ROADMAP_STATUS_LABELS } from "@/config/enums";
import { validAnchors } from "@/lib/business";

const quarters = Object.keys(QUARTER_LABELS) as [string, ...string[]];
const statuses = Object.keys(ROADMAP_STATUS_LABELS) as [string, ...string[]];

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
    .optional()
);

const optionalMoney = z.preprocess(
  emptyToUndefined,
  z.coerce.number().min(0, "Must be 0 or more").optional()
);

export const roadmapFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(200, "200 characters max"),
    year: z.coerce
      .number()
      .int("Invalid year")
      .min(2000, "Invalid year")
      .max(2100, "Invalid year"),
    quarter: z.enum(quarters),
    periodType: z.enum(["QUARTER", "HALF", "YEAR"]).default("QUARTER"),
    squadId: z.string().min(1, "Pick a squad"),
    status: z.enum(statuses),
    /*
      Las fechas ya no se cargan: las deriva el servicio del período. Se dejan
      declaradas y opcionales para que un formulario viejo que todavía las mande
      no falle, pero se ignoran.
    */
    startDate: optionalDate,
    endDate: optionalDate,
    objective: optionalText(2000),
    budgetPlanned: optionalMoney,
    budgetActual: optionalMoney,
    notes: optionalText(2000),
  })
  .refine((d) => validAnchors(d.periodType).includes(d.quarter), {
    message:
      "A half-year can only start in Q1 or Q3, and a year in Q1.",
    path: ["quarter"],
  });

export type RoadmapFormInput = z.infer<typeof roadmapFormSchema>;

/** Extrae un objeto plano desde FormData para validar con Zod. */
export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    obj[key] = value;
  }
  return obj;
}
