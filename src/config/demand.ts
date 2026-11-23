/**
 * Catálogo del embudo de demanda: con qué se evalúa un pedido, de qué tamaños
 * se habla, qué decisiones terminales existen y en qué situación está la ronda
 * que los agrupa.
 *
 * IMPORTANTE: este archivo es "edge-safe" (no importa Prisma ni `server-only`)
 * para poder usarse en componentes cliente. Los valores (claves) deben coincidir
 * exactamente con los enums de prisma/schema.prisma.
 */
import type { Tone } from "./enums";
import { TRIBES } from "./squads";

// --- Impacto y urgencia ---------------------------------------------------

/**
 * Tres niveles cada uno, y los carga **quien pide**: así funciona el formulario
 * con el que el área ya trabaja. La curación los valida después; no los inventa.
 */
export const IMPACT_LABELS = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
} as const;
export type ImpactName = keyof typeof IMPACT_LABELS;

export const URGENCY_LABELS = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
} as const;
export type UrgencyName = keyof typeof URGENCY_LABELS;

/**
 * Peso de cada nivel en la fórmula del puntaje. Alto 3, medio 2, bajo 1, de modo
 * que la suma va de 2 a 6. La fórmula vive en `src/lib/business.ts`; acá sólo
 * están los pesos, para que se puedan leer sin abrir la función.
 */
export const LEVEL_WEIGHT: Record<ImpactName, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

// --- Prioridad derivada ---------------------------------------------------

/**
 * No se reutiliza `Priority` del dominio a propósito: ésa tiene cuatro niveles y
 * la pone una persona sobre un proyecto. Ésta tiene tres y sale de una fórmula.
 * Atarlas obligaría a que evolucionen juntas.
 *
 * Sobrevive a la priorización por orden porque sigue siendo el **valor
 * declarado**: dice cuánto pesa un pedido, no en qué puesto quedó.
 */
export const DEMAND_PRIORITY_LABELS = {
  P1: "P1",
  P2: "P2",
  P3: "P3",
} as const;
export type DemandPriorityName = keyof typeof DEMAND_PRIORITY_LABELS;

export const DEMAND_PRIORITY_TONE: Record<DemandPriorityName, Tone> = {
  P1: "danger",
  P2: "warning",
  P3: "neutral",
};

// --- Tamaño ---------------------------------------------------------------

/**
 * Referencia para priorizar, no una estimación: la estimación sale de la sesión
 * del equipo y se mide en horas.
 *
 * La glosa va **separada del valor**. En la planilla de origen la celda dice
 * `S = 1 Week`, o sea que el dato viene pegado a su explicación, y entonces
 * cambiar la explicación cambia el dato de todas las filas.
 */
export const TSHIRT_LABELS = {
  S: "S",
  M: "M",
  L: "L",
  XL: "XL",
  XXL: "XXL",
} as const;
export type TshirtName = keyof typeof TSHIRT_LABELS;

/** Qué significa cada talle. Se muestra al lado, nunca dentro del valor. */
export const TSHIRT_GLOSS: Record<TshirtName, string> = {
  S: "1 week",
  M: "1 sprint",
  L: "2 sprints",
  XL: "1 month",
  XXL: "1 quarter",
};

// --- Disposición ----------------------------------------------------------

/**
 * La decisión terminal sobre un pedido. Es lo único del ciclo que se guarda como
 * dato: dónde está el pedido se deduce de sus campos, pero que alguien lo haya
 * descartado no se deduce de ninguno.
 */
export const DISPOSITION_LABELS = {
  DUPLICATE: "Duplicate",
  DISCARDED: "Discarded",
} as const;
export type DispositionName = keyof typeof DISPOSITION_LABELS;

// --- Situación de la ronda ------------------------------------------------

/**
 * La ronda avanza en un solo sentido, salvo por la reapertura, que exige motivo.
 * `CAPTURING` es la única situación en la que se pueden cargar y editar pedidos.
 */
export const ROUND_STATUS_LABELS = {
  CAPTURING: "Intake open",
  PRIORITIZING: "Prioritizing",
  ESTIMATING: "Estimating",
  CLOSED: "Closed",
} as const;
export type RoundStatusName = keyof typeof ROUND_STATUS_LABELS;

export const ROUND_STATUS_TONE: Record<RoundStatusName, Tone> = {
  CAPTURING: "progress",
  PRIORITIZING: "info",
  ESTIMATING: "review",
  CLOSED: "neutral",
};

/** Con la carga cerrada, los pedidos de la ronda no se tocan. */
export function isCaptureOpen(status: RoundStatusName): boolean {
  return status === "CAPTURING";
}

// --- Equivalencias de grafía de tribus ------------------------------------

/**
 * La planilla desde la que viene esta demanda escribe las tribus de otra manera
 * que `TRIBES`. Son las mismas seis.
 *
 * Es una tabla explícita y no una comparación aproximada: un emparejamiento
 * difuso que acierta el noventa por ciento de las veces es peor que ninguno,
 * porque el diez por ciento restante se descubre con los datos ya cargados.
 */
export const TRIBE_ALIASES: Record<string, string> = {
  Plataforma: "Platforms",
  "Revenue & Growth + Digital Product": "Revenue&Growth and Digital Products",
  "Finance & ERP": "Finance&ERP",
  Planning: "Planning",
  Operations: "Operations",
  Producto: "Product",
};

/**
 * Resuelve la grafía de una tribu contra el catálogo. Devuelve `null` si no se
 * reconoce, para que quien esté cargando pueda ver la fila señalada en vez de
 * quedarse con una tribu inventada.
 */
export function resolveTribe(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (TRIBES.includes(trimmed)) return trimmed;
  return TRIBE_ALIASES[trimmed] ?? null;
}

// --- Umbral de brecha de estimación ---------------------------------------

/**
 * Cuánto se puede alejar la estimación del equipo de la que propuso el agente
 * antes de que haya que escribir por qué. El doble o la mitad.
 *
 * Es un número puesto a ojo, y está acá y no enterrado en el servicio
 * justamente para poder recalibrarlo con las primeras rondas reales.
 */
export const ESTIMATION_GAP_RATIO = 2;
