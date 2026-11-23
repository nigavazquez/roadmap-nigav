import { z } from "zod";
import { TRIBES } from "@/config/squads";
import { AREAS } from "@/config/areas";
import {
  DISPOSITION_LABELS,
  IMPACT_LABELS,
  TSHIRT_LABELS,
  URGENCY_LABELS,
} from "@/config/demand";

const impacts = Object.keys(IMPACT_LABELS) as [string, ...string[]];
const urgencies = Object.keys(URGENCY_LABELS) as [string, ...string[]];
const tshirts = Object.keys(TSHIRT_LABELS) as [string, ...string[]];
const dispositions = Object.keys(DISPOSITION_LABELS) as [string, ...string[]];

/**
 * Un texto opcional del formulario, con tres estados distinguibles:
 *
 *   · ausente (`undefined`) — no se mandó, así que no se toca;
 *   · vacío (`null`) — se mandó en blanco, o sea que se quiere borrar;
 *   · con texto.
 *
 * La distinción importa en la curación: sin ella no habría forma de vaciar un
 * campo que se cargó mal, porque "no lo mandé" y "lo quiero vacío" llegarían
 * iguales.
 */
const opcional = z
  .string()
  .trim()
  .transform((v) => (v ? v : null))
  .optional();

/**
 * Un nivel elegido de un `select`, con los mismos tres estados que `opcional`.
 *
 * La opción «sin evaluar» de los formularios manda `""`, no nada. Sin traducirla
 * a `null` el enum la rechaza, y como esos campos no muestran error, el pedido
 * no se grababa y el formulario volvía vacío sin decir por qué.
 */
const nivel = (valores: [string, ...string[]]) =>
  z.preprocess((v) => (v === "" ? null : v), z.enum(valores).nullable().optional());

/**
 * Lo que hace falta para que un pedido exista.
 *
 * Cinco campos obligatorios y ninguno más. El impacto y la urgencia los carga
 * quien pide —así funciona el formulario con el que el área ya trabaja— pero no
 * se exigen: cuarenta y seis de las ciento veintinueve filas reales llegaron sin
 * ellos, y rechazarlas habría significado perder el pedido.
 *
 * El OKR y el KPI tampoco se exigen. Sólo treinta y dos filas nombran un Key
 * Result: pedirlo obligatorio fue lo que dejó el embudo anterior sin usar.
 */
export const captureSchema = z.object({
  title: z.string().trim().min(1, "The request needs a title.").max(300),
  problem: z.string().trim().min(1, "Say what problem it solves."),
  tribe: z.enum(TRIBES as [string, ...string[]]),
  requesterArea: z.enum(AREAS as [string, ...string[]]),
  requestedById: z.string().min(1, "Say who is asking."),

  outcome: opcional,
  okrRef: opcional,
  kpiNote: opcional,
  impact: nivel(impacts),
  urgency: nivel(urgencies),
  tshirt: nivel(tshirts),
});
export type CaptureInput = z.infer<typeof captureSchema>;

/**
 * La curación: lo que ajusta quien conduce la tribu después de que el pedido
 * entró. Todo opcional, porque curar es corregir de a poco.
 */
export const triageSchema = z.object({
  // El título y el problema también se corrigen acá. Dejarlos fuera fue un
  // error: un error de tipeo en el título quedaba para siempre, porque la
  // captura es la única vez que se escriben.
  title: z.string().trim().min(1).max(300).optional(),
  problem: z.string().trim().min(1).optional(),
  requesterArea: z.enum(AREAS as [string, ...string[]]).optional(),
  tribe: z.enum(TRIBES as [string, ...string[]]).optional(),
  ownerId: z
    .string()
    .transform((v) => (v ? v : null))
    .optional(),
  impact: nivel(impacts),
  urgency: nivel(urgencies),
  tshirt: nivel(tshirts),
  outcome: opcional,
  okrRef: opcional,
  kpiNote: opcional,
  dependsOnTribes: z.array(z.enum(TRIBES as [string, ...string[]])).optional(),
  dependencyNotes: opcional,
  techRef: opcional,
});
export type TriageInput = z.infer<typeof triageSchema>;

/**
 * Marcar duplicado o descartar. Cada decisión terminal pide su fundamento: la
 * planilla marcaba cuatro duplicados sin decir de cuál, y un descarte sin motivo
 * es indistinguible de un olvido.
 */
export const disposeSchema = z
  .object({
    disposition: z.enum(dispositions),
    duplicateOfId: z.string().optional(),
    discardReason: z.string().trim().optional(),
  })
  .refine((v) => v.disposition !== "DUPLICATE" || Boolean(v.duplicateOfId), {
    message: "Say which request it duplicates.",
    path: ["duplicateOfId"],
  })
  .refine(
    (v) => v.disposition !== "DISCARDED" || (v.discardReason ?? "").length >= 10,
    {
      message: "Say why it is being discarded.",
      path: ["discardReason"],
    }
  );
export type DisposeInput = z.infer<typeof disposeSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    // Las dependencias son selección múltiple: llegan repetidas con la misma
    // clave, y quedarse con la última perdería todas menos una.
    if (key === "dependsOnTribes") {
      const previo = obj[key];
      obj[key] = Array.isArray(previo) ? [...previo, value] : [value];
      continue;
    }
    obj[key] = value;
  }
  if (!obj.dependsOnTribes) obj.dependsOnTribes = [];
  return obj;
}
