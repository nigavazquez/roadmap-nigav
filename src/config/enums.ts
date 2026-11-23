/**
 * Catálogo central de enums del dominio con etiquetas en español y colores.
 *
 * IMPORTANTE: este archivo es "edge-safe" (no importa Prisma) para poder usarse
 * tanto en el proxy/edge como en componentes cliente. Los valores (claves) deben
 * coincidir exactamente con los enums de prisma/schema.prisma.
 */

// --- Roles globales -------------------------------------------------------
/*
  "Technical Lead" y "Developer" quedan en inglés, igual que "Stakeholder": son
  los nombres con los que se llaman los puestos en la casa, y traducirlos daría
  una etiqueta que nadie usa al hablar.

  El orden es el del alcance, de más a menos, porque así se lee el desplegable.
*/
export const GLOBAL_ROLE_LABELS = {
  ADMIN: "Administrator",
  TECHNICAL_LEAD: "Technical Lead",
  DEVELOPER: "Developer",
  STAKEHOLDER: "Stakeholder",
} as const;
export type GlobalRoleName = keyof typeof GLOBAL_ROLE_LABELS;

// --- Trimestres -----------------------------------------------------------
export const QUARTER_LABELS = {
  Q1: "Q1",
  Q2: "Q2",
  Q3: "Q3",
  Q4: "Q4",
} as const;
export type QuarterName = keyof typeof QUARTER_LABELS;

// --- Estados de roadmap ---------------------------------------------------
export const ROADMAP_STATUS_LABELS = {
  DRAFT: "Draft",
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  AT_RISK: "At risk",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
} as const;
export type RoadmapStatusName = keyof typeof ROADMAP_STATUS_LABELS;

// --- Estados de proyecto --------------------------------------------------
export const PROJECT_STATUS_LABELS = {
  NOT_STARTED: "Not started",
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  BLOCKED: "Blocked",
  AT_RISK: "At risk",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
} as const;
export type ProjectStatusName = keyof typeof PROJECT_STATUS_LABELS;

// --- Estados de tarea -----------------------------------------------------
export const TASK_STATUS_LABELS = {
  NOT_STARTED: "Not started",
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  BLOCKED: "Blocked",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
} as const;
export type TaskStatusName = keyof typeof TASK_STATUS_LABELS;

// Columnas sugeridas del tablero Kanban (subconjunto ordenado de TaskStatus).
export const KANBAN_COLUMNS: TaskStatusName[] = [
  "NOT_STARTED",
  "PLANNED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "BLOCKED",
  "COMPLETED",
];

// --- Prioridades ----------------------------------------------------------
export const PRIORITY_LABELS = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
} as const;
export type PriorityName = keyof typeof PRIORITY_LABELS;

// --- Riesgo ---------------------------------------------------------------
export const RISK_FACTOR_LABELS = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  VERY_HIGH: "Very high",
} as const;
export type RiskFactorName = keyof typeof RISK_FACTOR_LABELS;

export const RISK_LEVEL_LABELS = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
} as const;
export type RiskLevelName = keyof typeof RISK_LEVEL_LABELS;

export const RISK_STATUS_LABELS = {
  OPEN: "Open",
  MITIGATING: "Mitigating",
  ACCEPTED: "Accepted",
  CLOSED: "Closed",
} as const;
export type RiskStatusName = keyof typeof RISK_STATUS_LABELS;

// --- Bloqueos -------------------------------------------------------------
export const BLOCKER_STATUS_LABELS = {
  OPEN: "Open",
  IN_PROGRESS: "Being resolved",
  RESOLVED: "Resolved",
} as const;
export type BlockerStatusName = keyof typeof BLOCKER_STATUS_LABELS;

// --- Pedidos urgentes / trabajo no planificado ----------------------------
export const ADHOC_STATUS_LABELS = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  CANCELLED: "Cancelled",
} as const;
export type AdHocStatusName = keyof typeof ADHOC_STATUS_LABELS;

// --- Hitos ----------------------------------------------------------------
export const MILESTONE_STATUS_LABELS = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  DELAYED: "Delayed",
} as const;
export type MilestoneStatusName = keyof typeof MILESTONE_STATUS_LABELS;

// --- Semáforo -------------------------------------------------------------
export const SEMAPHORE_LABELS = {
  GREEN: "On target",
  YELLOW: "At risk",
  RED: "Missed",
} as const;
export type SemaphoreName = keyof typeof SEMAPHORE_LABELS;

// --- Tipo de trabajo ------------------------------------------------------
/**
 * Determina qué factor de productividad se aplica al estimar. Se infiere de
 * los tags `type:*` de Azure DevOps durante el import.
 */
export const WORK_KIND_LABELS = {
  BUILD: "Build",
  INTEGRATION: "Integration",
  INFRA: "Infrastructure",
  GOVERNANCE: "Governance",
  DISCOVERY: "Discovery",
  TECH_DEBT: "Tech debt",
  KTLO: "KTLO (support)",
  OTHER: "Unclassified",
} as const;
export type WorkKindName = keyof typeof WORK_KIND_LABELS;

// --- Capacidad por atención -------------------------------------------------
/** Cómo mide un squad su capacidad. Ver docs/capacidad.md. */
export const CAPACITY_MODEL_LABELS = {
  HOURS: "Hours",
  ATTENTION: "Human attention",
} as const;
export type CapacityModelName = keyof typeof CAPACITY_MODEL_LABELS;

/** Tamaño de una tarea en atención humana, no en horas de ejecución. */
export const ATTENTION_SIZE_LABELS = {
  S: "S",
  M: "M",
  L: "L",
} as const;
export type AttentionSizeName = keyof typeof ATTENTION_SIZE_LABELS;

export const ATTENTION_SIZE_GLOSS: Record<AttentionSizeName, string> = {
  S: "Less than one focus day",
  M: "One to three focus days",
  L: "More than three focus days: split it",
};

// --- Tipos de dependencia -------------------------------------------------
export const DEPENDENCY_TYPE_LABELS = {
  FINISH_TO_START: "Finish → Start",
  START_TO_START: "Start → Start",
  FINISH_TO_FINISH: "Finish → Finish",
  START_TO_FINISH: "Start → Finish",
} as const;
export type DependencyTypeName = keyof typeof DEPENDENCY_TYPE_LABELS;

/**
 * Tono visual para badges/indicadores. Mapea a clases utilitarias definidas en
 * globals.css (data-tone) para mantener consistencia en claro/oscuro.
 */
export type Tone =
  | "neutral"
  | "info"
  | "progress"
  | "review"
  | "success"
  | "warning"
  | "danger"
  | "critical"
  | "cancelled";

export const WORK_KIND_TONE: Record<WorkKindName, Tone> = {
  BUILD: "progress",
  INTEGRATION: "info",
  INFRA: "neutral",
  GOVERNANCE: "warning",
  DISCOVERY: "info",
  TECH_DEBT: "danger",
  KTLO: "review",
  OTHER: "neutral",
};

/**
 * Tonos de prioridad, **sólo para gráficos de distribución**.
 *
 * En listas y tarjetas la prioridad ya no se pinta: va como marca ordinal (ver
 * `components/shared/priority-mark`). Antes ALTA era `danger`, el mismo rojo
 * que BLOQUEADA, y con el 80% de las tareas en ALTA el rojo dejaba de
 * significar algo.
 *
 * Acá sobrevive una rampa de calor porque un gráfico de barras necesita
 * distinguir sus categorías entre sí, y el contexto —un gráfico rotulado
 * "Priority"— no se confunde con el estado de una fila.
 */
export const PRIORITY_TONE: Record<PriorityName, Tone> = {
  CRITICAL: "danger",
  HIGH: "warning",
  MEDIUM: "info",
  LOW: "neutral",
};

/*
  Un estado, un tono. Antes PLANIFICADO y EN REVISIÓN compartían `info`, y SIN
  INICIAR compartía `neutral` con CANCELADO: cuatro estados que se veían de a
  pares idénticos. El segundo par era el caro, porque lo cancelado no cuenta ni
  para el avance ni para las horas y se veía igual que lo que todavía no
  arrancó.
*/
/*
  `satisfies` y no una anotación: así se chequea que estén los ocho estados y que
  cada tono exista, pero el tipo que queda es el de los tonos realmente usados en
  lugar de `Tone` entero. Importa porque el Gantt dibuja barras y no tiene una
  para `critical`: con la anotación, reusar este mapa allá no compilaba y la
  salida fue hacerse una copia, que es de dónde vino que ese gráfico se quedara
  en español. Ahora reusarlo compila, y si algún día un estado pasa a `critical`
  deja de compilar en el Gantt, que es justo donde hay que decidir qué barra usa.
*/
export const PROJECT_STATUS_TONE = {
  NOT_STARTED: "neutral",
  PLANNED: "info",
  IN_PROGRESS: "progress",
  IN_REVIEW: "review",
  BLOCKED: "danger",
  AT_RISK: "warning",
  COMPLETED: "success",
  CANCELLED: "cancelled",
} satisfies Record<ProjectStatusName, Tone>;

export const TASK_STATUS_TONE: Record<TaskStatusName, Tone> = {
  NOT_STARTED: "neutral",
  PLANNED: "info",
  IN_PROGRESS: "progress",
  IN_REVIEW: "review",
  BLOCKED: "danger",
  COMPLETED: "success",
  CANCELLED: "cancelled",
};

export const ROADMAP_STATUS_TONE: Record<RoadmapStatusName, Tone> = {
  DRAFT: "neutral",
  PLANNED: "info",
  IN_PROGRESS: "progress",
  AT_RISK: "warning",
  COMPLETED: "success",
  CANCELLED: "cancelled",
};

export const RISK_LEVEL_TONE: Record<RiskLevelName, Tone> = {
  LOW: "success",
  MEDIUM: "warning",
  HIGH: "danger",
  CRITICAL: "critical",
};

export const RISK_STATUS_TONE: Record<RiskStatusName, Tone> = {
  OPEN: "warning",
  MITIGATING: "info",
  ACCEPTED: "neutral",
  CLOSED: "success",
};

export const BLOCKER_STATUS_TONE: Record<BlockerStatusName, Tone> = {
  OPEN: "danger",
  IN_PROGRESS: "warning",
  RESOLVED: "success",
};

export const ADHOC_STATUS_TONE: Record<AdHocStatusName, Tone> = {
  PENDING: "warning",
  IN_PROGRESS: "progress",
  DONE: "success",
  CANCELLED: "neutral",
};

export const MILESTONE_STATUS_TONE: Record<MilestoneStatusName, Tone> = {
  PENDING: "neutral",
  IN_PROGRESS: "progress",
  COMPLETED: "success",
  DELAYED: "danger",
};

export const SEMAPHORE_TONE: Record<SemaphoreName, Tone> = {
  GREEN: "success",
  YELLOW: "warning",
  RED: "danger",
};

/** Convierte un mapa de labels `as const` en opciones para <select>. */
export function toOptions<T extends Record<string, string>>(
  labels: T
): Array<{ value: keyof T; label: string }> {
  return (Object.entries(labels) as Array<[keyof T, string]>).map(
    ([value, label]) => ({ value, label })
  );
}
