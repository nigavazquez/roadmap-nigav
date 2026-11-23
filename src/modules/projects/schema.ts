import { z } from "zod";
import { PRIORITY_LABELS, PROJECT_STATUS_LABELS } from "@/config/enums";
import { PROJECT_KEY_RE } from "@/lib/task-code";
import { parseCommitPeriod } from "@/lib/business";

const statuses = Object.keys(PROJECT_STATUS_LABELS) as [string, ...string[]];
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

const optionalMoney = z.preprocess(
  emptyToUndefined,
  z.coerce.number().min(0, "Must be 0 or more").optional()
);

const optionalId = z.preprocess(
  emptyToUndefined,
  z.string().cuid().optional()
);

const boolField = z.preprocess(
  (v) => v === "on" || v === "true" || v === true,
  z.boolean()
);

export const projectFormSchema = z
  .object({
    roadmapId: z.string().min(1, "Roadmap is required"),
    /*
      De qué proceso se arma el proyecto. Vacío es "proyecto vacío", que sigue
      siendo el caso normal: una tribu sin catálogo nunca ve este campo.
    */
    templateVersionId: z.preprocess(
      (v) => (v === "" || v == null ? undefined : v),
      z.string().optional()
    ),
    /*
      Países a los que va. Llega como una lista separada por comas desde el
      formulario, que es lo que un `FormData` sabe transportar.
    */
    destinations: z.preprocess(
      (v) =>
        typeof v === "string"
          ? v.split(",").map((x) => x.trim()).filter(Boolean)
          : Array.isArray(v)
            ? v
            : [],
      z.array(z.string())
    ),
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(200, "200 characters max"),
    description: optionalText(4000),
    /*
      Clave corta: el prefijo del código de las tareas del proyecto. Vacía
      significa "derivala del nombre", no "sin clave": sin clave no habría con
      qué numerar las tareas, y una tarea sin número no se puede nombrar.
    */
    key: z.preprocess(
      (v) => (v === "" || v == null ? undefined : String(v).trim().toUpperCase()),
      z
        .string()
        .regex(
          PROJECT_KEY_RE,
          "2 to 8 letters or digits, no spaces or symbols"
        )
        .optional()
    ),
    categoryId: optionalId,
    ownerId: optionalId,
    status: z.enum(statuses),
    priority: z.enum(priorities),
    /*
      Período de compromiso en su forma de texto, "2026-Q4". Vacío es "sin
      período": el campo siempre viaja en el formulario, así que no hay un
      tercer estado de "no lo toqué".
    */
    commitPeriod: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .toUpperCase()
        .refine((v) => parseCommitPeriod(v) !== null, {
          message: "Pick a quarter, like 2026-Q4",
        })
        .optional()
    ),
    plannedStart: optionalDate,
    plannedEnd: optionalDate,
    actualStart: optionalDate,
    actualEnd: optionalDate,
    // Contexto de negocio
    objective: optionalText(2000),
    problem: optionalText(2000),
    rationale: optionalText(2000),
    approach: optionalText(2000),
    businessImpact: optionalText(2000),
    kpiName: optionalText(200),
    kpiTarget: optionalText(200),
    successCriteria: optionalText(2000),
    slaCommitment: optionalText(500),
    budgetPlanned: optionalMoney,
    budgetActual: optionalMoney,
    budgetNotApplicable: boolField,
  })
  .refine(
    (d) => !d.plannedStart || !d.plannedEnd || d.plannedStart <= d.plannedEnd,
    {
      message: "The planned end date must be after the start",
      path: ["plannedEnd"],
    }
  )
  .refine(
    (d) => !d.actualStart || !d.actualEnd || d.actualStart <= d.actualEnd,
    {
      message: "The actual end date must be after the start",
      path: ["actualEnd"],
    }
  );

export type ProjectFormInput = z.infer<typeof projectFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    obj[key] = value;
  }
  return obj;
}
