import { z } from "zod";

const clearableHours = z.preprocess(
  (v) => (v === "" ? null : v),
  z.coerce
    .number({ message: "Enter the hours" })
    .min(0, "It cannot be negative")
    .max(1000, "Check the value: it looks too high")
    .nullable()
    .optional()
);

/** Carga de capacidad de una persona en un sprint. */
export const capacityFormSchema = z.object({
  sprintId: z.string().min(1, "Sprint is missing"),
  userId: z.string().min(1, "Pick a person"),
  availableHours: z.coerce
    .number({ message: "Enter the available hours" })
    .min(0, "It cannot be negative")
    .max(1000, "Check the value: it looks too high"),
  /*
    KTLO de la persona en el sprint. Ausente = no se toca —el formulario del
    modo por horas no lo manda y no tiene que pisarlo—; vacío = se borra.
  */
  ktloPlannedHours: clearableHours,
  ktloActualHours: clearableHours,
  notes: z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.string().trim().max(500).optional()
  ),
});
export type CapacityFormInput = z.infer<typeof capacityFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
