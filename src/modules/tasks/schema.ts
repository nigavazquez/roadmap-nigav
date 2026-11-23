import { z } from "zod";
import {
  ATTENTION_SIZE_LABELS,
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  WORK_KIND_LABELS,
} from "@/config/enums";

const statuses = Object.keys(TASK_STATUS_LABELS) as [string, ...string[]];
const priorities = Object.keys(PRIORITY_LABELS) as [string, ...string[]];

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

const optionalHours = z.preprocess(
  emptyToUndefined,
  z.coerce.number().min(0, "Must be 0 or more").max(100000).optional()
);

const optionalId = z.preprocess(emptyToUndefined, z.string().cuid().optional());

/**
 * Un enum que distingue "no lo toques" de "borralo": ausente queda `undefined`
 * y no se escribe; vacío es `null` y lo borra. Así quien no conoce el campo —el
 * alta rápida, un llamador viejo— no pisa lo que cargó el import.
 */
const clearableEnum = <T extends Record<string, string>>(labels: T) =>
  z.preprocess(
    (v) => (v === "" ? null : v),
    z.enum(Object.keys(labels) as [keyof T & string, ...(keyof T & string)[]]).nullable().optional()
  );



export const taskFormSchema = z
  .object({
    projectId: z.string().min(1, "Project is missing"),
    phaseId: optionalId,
    parentId: optionalId,
    /// Vacío = automático: el sprint lo pone la fecha fin. Con valor, queda
    /// fijado a mano y las fechas dejan de moverlo.
    sprintId: optionalId,
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(300, "300 characters max"),
    description: optionalText(4000),
    status: z.enum(statuses),
    priority: z.enum(priorities),
    ownerId: optionalId,
    startDate: optionalDate,
    dueDate: optionalDate,
    estimatedHours: optionalHours,
    size: clearableEnum(ATTENTION_SIZE_LABELS),
    workKind: clearableEnum(WORK_KIND_LABELS),
    // `spentHours` no está en el formulario: lo deriva el dominio de los días
    // hábiles entre "en progreso" y "completado". Igual `progress`, que sale de
    // las subtareas cerradas, y las fechas reales, que las sella el cambio de
    // estado. Dejarlos editables invitaría a que el número declarado y el
    // calculado se contradigan.
    acceptanceCriteria: optionalText(4000),
  })
  .superRefine((d, ctx) => {
    // Toda tarea de primer nivel pertenece a una fase: sin eso el trabajo
    // termina en un cajón "Sin fase" que no aparece agrupado en ningún lado.
    // Las subtareas no la piden: heredan la de su tarea padre.
    if (!d.parentId && !d.phaseId) {
      ctx.addIssue({
        code: "custom",
        message: "Pick a phase. If the project has none, create one first.",
        path: ["phaseId"],
      });
    }
    if (d.startDate && d.dueDate && d.startDate > d.dueDate) {
      ctx.addIssue({
        code: "custom",
        message: "The deadline must be after the start",
        path: ["dueDate"],
      });
    }
    // Regla: las tareas críticas exigen responsable y fecha límite.
    if (d.priority === "CRITICAL") {
      if (!d.ownerId) {
        ctx.addIssue({
          code: "custom",
          message: "A critical task needs an owner",
          path: ["ownerId"],
        });
      }
      if (!d.dueDate) {
        ctx.addIssue({
          code: "custom",
          message: "A critical task needs a deadline",
          path: ["dueDate"],
        });
      }
    }
  });

export type TaskFormInput = z.infer<typeof taskFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key === "collaborators") continue; // se leen con getAll aparte
    obj[key] = value;
  }
  return obj;
}
