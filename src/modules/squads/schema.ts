import { z } from "zod";
import { CAPACITY_MODEL_LABELS } from "@/config/enums";

const capacityModels = Object.keys(CAPACITY_MODEL_LABELS) as [
  keyof typeof CAPACITY_MODEL_LABELS,
  ...(keyof typeof CAPACITY_MODEL_LABELS)[],
];

export const squadFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "120 characters max"),
  tribes: z
    .array(z.string().trim().min(1))
    .min(1, "Pick at least one tribe"),
  isActive: z.preprocess((v) => v === "on" || v === true, z.boolean()),
  /// Cómo mide su capacidad. Sin valor queda en horas, que es lo de siempre.
  capacityModel: z.preprocess(
    (v) => (v === "" || v == null ? "HOURS" : v),
    z.enum(capacityModels)
  ),
  /// Tope de frentes en curso por persona, para el modo por atención.
  wipLimit: z.preprocess(
    (v) => (v === "" || v == null ? 3 : v),
    z.coerce.number().int("Whole number").min(1, "At least 1").max(20, "20 max")
  ),
});

export type SquadFormInput = z.infer<typeof squadFormSchema>;

/**
 * Extrae un objeto plano desde FormData. `tribes` puede venir repetido (varios
 * checkboxes con el mismo name), por eso se usa getAll.
 */
export function parseSquadFormData(formData: FormData): Record<string, unknown> {
  return {
    name: formData.get("name"),
    tribes: formData.getAll("tribes").map(String),
    isActive: formData.get("isActive"),
    capacityModel: formData.get("capacityModel"),
    wipLimit: formData.get("wipLimit"),
  };
}
