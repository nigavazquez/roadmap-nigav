import { z } from "zod";
import { TRIBES } from "@/config/squads";
import { QUARTER_LABELS } from "@/config/enums";

const quarters = Object.keys(QUARTER_LABELS) as [string, ...string[]];

export const openRoundSchema = z.object({
  tribe: z.enum(TRIBES as [string, ...string[]]),
  year: z.coerce.number().int().min(2020).max(2100),
  quarter: z.enum(quarters),
});
export type OpenRoundInput = z.infer<typeof openRoundSchema>;

/**
 * Reabrir exige el motivo, y exige que diga algo.
 *
 * El mínimo no es cosmético: un campo obligatorio que acepta un espacio es un
 * campo opcional con más pasos. Es el mismo criterio con el que se bloquea una
 * tarea, donde el botón queda deshabilitado hasta que hay texto.
 */
export const reopenRoundSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Say why it is being reopened: ten characters get you nowhere."),
});
export type ReopenRoundInput = z.infer<typeof reopenRoundSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
