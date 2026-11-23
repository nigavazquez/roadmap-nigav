import type { RiskFactorName, RiskLevelName } from "@/config/enums";
import {
  ESTIMATION_GAP_RATIO,
  LEVEL_WEIGHT,
  type DemandPriorityName,
  type ImpactName,
  type UrgencyName,
} from "@/config/demand";
import { AR_OFFSET } from "@/lib/dates";
import { clampPercent } from "@/lib/utils";
import { daysUntil, toDateInputValue } from "@/lib/dates";

/**
 * Nivel de riesgo calculado a partir de probabilidad × impacto.
 * Escala de factores: LOW=1, MEDIUM=2, HIGH=3, VERY_HIGH=4 → score 1..16.
 */
const RISK_FACTOR_SCORE: Record<RiskFactorName, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  VERY_HIGH: 4,
};

export function computeRiskLevel(
  probability: RiskFactorName,
  impact: RiskFactorName
): RiskLevelName {
  const score = RISK_FACTOR_SCORE[probability] * RISK_FACTOR_SCORE[impact];
  if (score >= 12) return "CRITICAL";
  if (score >= 6) return "HIGH";
  if (score >= 3) return "MEDIUM";
  return "LOW";
}

/**
 * Estado de cumplimiento de una fecha límite (regla de negocio):
 *  - "overdue": vencida y no completada (rojo).
 *  - "due_soon": vence dentro de los próximos N días, N=5 (amarillo).
 *  - "on_track": con margen.
 *  - null: sin fecha o ya completada.
 */
export type DueStatus = "overdue" | "due_soon" | "on_track";

export function getDueStatus(
  dueDate: Date | string | null | undefined,
  isCompleted: boolean,
  now: Date = new Date(),
  warnWithinDays = 5
): DueStatus | null {
  if (!dueDate || isCompleted) return null;
  const days = daysUntil(dueDate, now);
  if (days == null) return null;
  if (days < 0) return "overdue";
  if (days <= warnWithinDays) return "due_soon";
  return "on_track";
}

/** Promedio de avance a partir de elementos hijos (subtareas o tareas). */
export function averageProgress(
  children: Array<{ progress: number }>
): number {
  if (children.length === 0) return 0;
  const total = children.reduce((sum, c) => sum + (c.progress ?? 0), 0);
  return clampPercent(total / children.length);
}

// ---------------------------------------------------------------------------
// Horas: sumarización y capacidad
// ---------------------------------------------------------------------------

/** Nodo mínimo para sumar horas: una tarea con sus subtareas. */
export interface HourNode {
  estimatedHours: number | null;
  spentHours: number | null;
  /**
   * Trabajo que se decidió no hacer. No suma horas estimadas ni cuenta como
   * tarea, pero **sí conserva las gastadas**: lo que se estimó ya no va a
   * ocurrir, y lo que se gastó ocurrió igual.
   */
  cancelled?: boolean;
  subtasks?: HourNode[];
}

export interface HourTotals {
  /** Horas efectivas del subárbol. */
  estimated: number;
  spent: number;
  /** Tareas del subárbol, y cuántas tienen estimación cargada. */
  taskCount: number;
  estimatedCount: number;
}

/**
 * Horas efectivas de una tarea con todo su subárbol.
 *
 * La regla es `max(horas propias, Σ horas de las hijas)`, y el `max` no es
 * cosmético: hay tareas padre que traen estimación propia *y* además tienen
 * hijas estimadas. Quedarse sólo con la suma de las hijas descartaría el
 * trabajo del padre que todavía no está desglosado; quedarse sólo con lo
 * propio ignoraría el desglose. El mayor de los dos es el único que no pierde
 * información.
 *
 * Sumar el subárbol entero (padre + hijas) sería doble conteo.
 */
export function sumSubtree(node: HourNode): HourTotals {
  const children = node.subtasks ?? [];
  const childTotals = children.map(sumSubtree);

  const childEstimated = childTotals.reduce((s, c) => s + c.estimated, 0);
  const childSpent = childTotals.reduce((s, c) => s + c.spent, 0);
  /*
    Lo cancelado no aporta horas estimadas ni se cuenta como tarea: un proyecto
    con seis de ocho tareas delegadas a otro squad mostraba las 136 horas
    originales, mientras la capacidad —que sí descarta lo cancelado— contaba
    otra cosa. Dos números para lo mismo, y ninguno decía cuánto falta.

    Las gastadas se conservan, que es la otra mitad de la verdad: ese tiempo se
    gastó, lo hayan cancelado después o no.
  */
  const own = node.cancelled ? 0 : (node.estimatedHours ?? 0);
  const ownSpent = node.spentHours ?? 0;

  return {
    estimated: Math.max(own, childEstimated),
    spent: Math.max(ownSpent, childSpent),
    taskCount:
      (node.cancelled ? 0 : 1) +
      childTotals.reduce((s, c) => s + c.taskCount, 0),
    estimatedCount:
      (!node.cancelled && node.estimatedHours != null ? 1 : 0) +
      childTotals.reduce((s, c) => s + c.estimatedCount, 0),
  };
}

/** Suma un conjunto de tareas raíz (las de una fase o de un proyecto). */
export function sumRoots(roots: HourNode[]): HourTotals {
  return roots.map(sumSubtree).reduce<HourTotals>(
    (acc, t) => ({
      estimated: acc.estimated + t.estimated,
      spent: acc.spent + t.spent,
      taskCount: acc.taskCount + t.taskCount,
      estimatedCount: acc.estimatedCount + t.estimatedCount,
    }),
    { estimated: 0, spent: 0, taskCount: 0, estimatedCount: 0 }
  );
}

/**
 * La parte de la estimación de una tarea que sus hijas todavía no cubren.
 *
 * Es lo que la tarea aporta a la demanda de un sprint o del backlog, imputado a
 * su responsable. Las hijas aportan lo suyo a los suyos. Como
 * `derivadas(t) = max(propias, Σ derivadas(hijas)) = propia(t) + Σ derivadas(hijas)`,
 * sumar esto sobre un árbol entero da exactamente `sumSubtree(raíz).estimated`:
 * la misma regla que la fase, sin perder a quién le toca cada hora.
 *
 * `childDerived` son las horas derivadas de las hijas vivas —estén en el sprint
 * que estén, o cerradas—, porque lo que importa es cuánto del padre ya se desglosó.
 */
export function ownShare(
  estimatedHours: number | null | undefined,
  childDerived: Array<number | null | undefined>
): number {
  const own = estimatedHours ?? 0;
  const children = childDerived.reduce<number>((s, h) => s + (h ?? 0), 0);
  return Math.max(0, own - children);
}

/**
 * Estimado sugerido contemplando que el equipo desarrolla con Claude Max.
 *
 * Devuelve `null` cuando no hay estimación cargada: no se inventa un número,
 * porque una capacidad calculada sobre datos inventados es peor que una
 * capacidad incompleta y declarada como tal.
 */
export function suggestedHours(
  estimatedHours: number | null | undefined,
  factor: number | null | undefined
): number | null {
  if (estimatedHours == null || factor == null) return null;
  return Math.round(estimatedHours * factor * 10) / 10;
}

/** Carga a partir de la cual una persona está al límite (amarillo). */
export const CAPACITY_YELLOW = 0.85;
/** Carga a partir de la cual una persona está sobrecargada (rojo). */
export const CAPACITY_RED = 1;

/**
 * Semáforo de carga: demanda contra capacidad disponible.
 *
 * Mismo patrón de umbrales que `computeRiskLevel` y `getDueStatus`. Sin
 * capacidad declarada devuelve `null` — no hay con qué comparar, y pintar
 * verde por defecto sería mentir.
 */
export function capacityStatus(
  demandHours: number,
  availableHours: number | null | undefined
): { ratio: number; semaphore: "GREEN" | "YELLOW" | "RED" } | null {
  if (availableHours == null || availableHours <= 0) return null;
  const ratio = demandHours / availableHours;
  if (ratio > CAPACITY_RED) return { ratio, semaphore: "RED" };
  if (ratio > CAPACITY_YELLOW) return { ratio, semaphore: "YELLOW" };
  return { ratio, semaphore: "GREEN" };
}

// ---------------------------------------------------------------------------
// Capacidad por atención humana
// ---------------------------------------------------------------------------

type Light = "GREEN" | "YELLOW" | "RED";

/** Proporción del foco que puede irse en KTLO antes de encender el ámbar. */
export const KTLO_REFERENCE = 0.4;

/** Estados en los que una tarea ocupa la atención de su responsable. */
const ATTENDING = new Set(["IN_PROGRESS", "IN_REVIEW"]);

/**
 * Semáforo del WIP contra el tope del squad: por debajo verde, en el tope ámbar,
 * por encima rojo. Con el tope por defecto (3): hasta 2 verde, 3 ámbar, 4 rojo.
 */
export function wipSemaphore(wip: number, limit: number): Light {
  if (wip > limit) return "RED";
  if (wip === limit) return "YELLOW";
  return "GREEN";
}

export interface FrontCandidate {
  status: string;
  ownerId: string | null;
  workKind: string | null;
  parent: { status: string; ownerId: string | null } | null;
}

/**
 * Si una tarea es un frente abierto de su responsable.
 *
 * Cuenta lo que está en curso o en revisión —revisar lo que produjo un agente
 * también es atención— y no lo bloqueado, que espera a otro. El KTLO no es un
 * frente: es interrupción, y se mide en horas. Una subtarea en curso dentro de
 * un padre también en curso de la misma persona es el mismo frente.
 */
export function isFront(t: FrontCandidate): boolean {
  if (!t.ownerId || !ATTENDING.has(t.status) || t.workKind === "KTLO") return false;
  if (t.parent && ATTENDING.has(t.parent.status) && t.parent.ownerId === t.ownerId) {
    return false;
  }
  return true;
}

/**
 * Horas de KTLO a usar: las reales si se cargaron, si no las planificadas, y de
 * cuál se trata. `null` si no hay ninguna.
 */
export function ktloHours(
  planned: number | null | undefined,
  actual: number | null | undefined
): { hours: number; source: "actual" | "planned" } | null {
  if (actual != null) return { hours: actual, source: "actual" };
  if (planned != null) return { hours: planned, source: "planned" };
  return null;
}

/**
 * KTLO como proporción del foco. Sin foco declarado no hay con qué comparar y
 * devuelve `null`, en vez de suponer un foco.
 */
export function ktloShare(
  ktlo: number | null | undefined,
  focusHours: number | null | undefined
): number | null {
  if (ktlo == null || focusHours == null || focusHours <= 0) return null;
  return ktlo / focusHours;
}

/**
 * Estado de una persona en modo atención: el WIP manda, y un KTLO por encima de
 * la referencia lo sube a ámbar. Sin WIP (sprint futuro) y sin KTLO comparable
 * no hay estado.
 */
export function attentionStatus(
  wip: Light | null,
  ktloRatio: number | null
): Light | null {
  if (wip === "RED") return "RED";
  const ktloHigh = ktloRatio != null && ktloRatio > KTLO_REFERENCE;
  if (wip === "YELLOW" || ktloHigh) return "YELLOW";
  if (wip === "GREEN" || ktloRatio != null) return "GREEN";
  return null;
}

/** Mediana, o `null` sin datos. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// ---------------------------------------------------------------------------
// Horas de trabajo transcurridas
// ---------------------------------------------------------------------------

/** Jornada laboral considerada para medir cuánto llevó una tarea. */
export const WORK_HOURS_PER_DAY = 8;

/**
 * Horas de trabajo entre dos instantes, contando sólo días hábiles.
 *
 * Se usa para llenar "horas utilizadas" a partir de cuándo la tarea pasó a en
 * progreso y cuándo se completó. Cuenta días hábiles y no horas de reloj porque
 * una tarea que arranca un viernes y se cierra el lunes no consumió 72 horas de
 * trabajo; y el primer día cuenta completo, de modo que algo abierto y cerrado
 * el mismo día no dé cero.
 *
 * Es una aproximación —no sabe de feriados ni de dedicación parcial— y por eso
 * el valor queda editable.
 */
export function workingHoursBetween(
  from: Date | null | undefined,
  to: Date | null | undefined
): number | null {
  if (!from || !to) return null;
  if (to.getTime() < from.getTime()) return null;

  let days = 0;
  const cursor = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())
  );
  const last = new Date(
    Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
  );
  while (cursor.getTime() <= last.getTime()) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) days += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  // Arrancar y cerrar un fin de semana no da cero: se cuenta una jornada.
  return Math.max(1, days) * WORK_HOURS_PER_DAY;
}

/** Rango de un sprint, lo mínimo que hace falta para ubicar una fecha. */
export interface SprintRange {
  id: string;
  startDate: Date;
  endDate: Date;
}

/**
 * Sprint al que pertenece una tarea, deducido de su fecha fin.
 *
 * La fecha fin y no la de inicio: el sprint es dónde la tarea se compromete a
 * aterrizar. Está medido contra datos reales —de las 107 tareas que traían
 * iteración de ADO, 107 tienen fecha fin y **101 caen en ese mismo sprint**—
 * así que la regla reproduce la decisión humana en el 94% de los casos. Usar
 * `startDate` como respaldo cuando no hay fecha fin no agregaba ni una tarea,
 * así que no está.
 *
 * Compara por día calendario en zona AR, no por instante: las fechas del
 * dominio son "solo día" ancladas a medianoche AR y los rangos de sprint
 * vienen de ADO con otra referencia horaria. Comparando timestamps, el primer
 * y el último día del sprint se caen del rango.
 */
export function sprintForDate(
  due: Date | null | undefined,
  sprints: SprintRange[]
): string | null {
  if (!due) return null;
  const day = toDateInputValue(due);
  if (!day) return null;
  const hit = sprints.find(
    (s) => toDateInputValue(s.startDate) <= day && day <= toDateInputValue(s.endDate)
  );
  return hit?.id ?? null;
}

/**
 * Avance de una tarea a partir de sus subtareas cerradas.
 *
 * Es la cantidad de subtareas completadas sobre el total, dejando afuera las
 * canceladas: una subtarea cancelada no es trabajo cumplido ni pendiente, así
 * que sale del denominador. Si todas están canceladas no hay nada que medir y
 * el avance queda en 0.
 */
export function progressFromChildren(
  children: Array<{ status: string }>
): number | null {
  const vivas = children.filter((c) => c.status !== "CANCELLED");
  if (vivas.length === 0) return children.length > 0 ? 0 : null;
  const hechas = vivas.filter((c) => c.status === "COMPLETED").length;
  return clampPercent((hechas / vivas.length) * 100);
}

/**
 * Resumen de las subtareas para mostrarlo en una tarjeta: cuántas cumplidas
 * sobre cuántas cuentan, y el porcentaje.
 *
 * Devuelve `null` cuando no hay nada que medir —sin subtareas, o todas
 * canceladas—: en una hoja el avance es binario y ya lo dice el estado, así que
 * una barra al 0% o al 100% sería ruido.
 *
 * El porcentaje sale de `progressFromChildren`, la misma función que mantiene
 * `Task.derivedProgress`, para que una tarjeta no pueda mostrar un número
 * distinto del que guarda la base.
 */
export function subtaskSummary(
  subtasks: Array<{ status: string }>
): { done: number; total: number; percent: number } | null {
  if (subtasks.length === 0) return null;
  const vivas = subtasks.filter((s) => s.status !== "CANCELLED");
  if (vivas.length === 0) return null;
  return {
    done: vivas.filter((s) => s.status === "COMPLETED").length,
    total: vivas.length,
    percent: progressFromChildren(subtasks) ?? 0,
  };
}

/** Duración de un sprint en milisegundos. La cadencia del equipo es quincenal. */
export const SPRINT_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Número de sprint dentro del año, a partir de su fecha de inicio.
 *
 * Azure DevOps numera de corrido desde que arrancó el proyecto (el Sprint 43
 * es el 43° de la historia), que no le dice nada a nadie. Acá se renumera por
 * año: el primer sprint que arranca en enero es el 1.
 *
 * Se calcula retrocediendo de a 14 días hasta salir del año, en vez de
 * hardcodear un offset. Así sigue funcionando en 2027 sin tocar código.
 *
 * Usa getters UTC a propósito: las fechas vienen ancladas a medianoche
 * argentina (03:00 UTC), así que la fecha UTC coincide con la del calendario
 * local y el resultado no depende de la zona horaria de la máquina.
 */
export function sprintNumberInYear(start: Date): { year: number; number: number } {
  const year = start.getUTCFullYear();
  let firstOfYear = start.getTime();
  while (new Date(firstOfYear - SPRINT_MS).getUTCFullYear() === year) {
    firstOfYear -= SPRINT_MS;
  }
  return {
    year,
    number: Math.round((start.getTime() - firstOfYear) / SPRINT_MS) + 1,
  };
}

/**
 * Fecha de inicio del primer sprint de un año, según el calendario.
 *
 * El primer lunes del año. Los sprints arrancan lunes porque es como trabaja el
 * equipo, y anclar al calendario —en vez de a una fecha fija— hace que la
 * generación sea la misma todos los años sin tocar código.
 */
export function firstSprintStart(year: number): Date {
  const enero = new Date(Date.UTC(year, 0, 1));
  // getUTCDay: 0 domingo, 1 lunes. Se avanza hasta el primer lunes.
  const hastaLunes = (8 - enero.getUTCDay()) % 7;
  return new Date(Date.UTC(year, 0, 1 + hastaLunes));
}

export interface GeneratedSprint {
  number: number;
  startDate: Date;
  endDate: Date;
}

/**
 * Sprints de un año completo, con la cadencia quincenal del equipo.
 *
 * @param anchor inicio del sprint 1. Si se omite, el primer lunes del año.
 *
 * El ancla existe porque un squad puede tener sprints que vinieron de Azure
 * DevOps con otro arranque. Generar con el calendario a secas los numeraría
 * distinto que los importados y chocarían: el ancla permite alinear la
 * generación a lo que ya hay.
 *
 * Corta cuando el sprint siguiente arrancaría en el año próximo, para que un
 * sprint pertenezca al año en que empieza — que es la misma convención que usa
 * `sprintNumberInYear` al renumerar lo importado.
 */
export function generateSprintsForYear(
  year: number,
  anchor?: Date
): GeneratedSprint[] {
  const inicio = anchor ?? firstSprintStart(year);
  const out: GeneratedSprint[] = [];
  let t = inicio.getTime();
  let n = 1;
  while (new Date(t).getUTCFullYear() === year) {
    out.push({
      number: n,
      startDate: new Date(t),
      // Termina el día anterior al arranque del siguiente: sin huecos ni
      // solapamientos, que es lo que después permite derivar el sprint de una
      // fecha fin sin ambigüedad.
      endDate: new Date(t + SPRINT_MS - 24 * 60 * 60 * 1000),
    });
    t += SPRINT_MS;
    n += 1;
  }
  return out;
}

/** Nombre visible, derivado del año y el número. */
export function sprintName(year: number, number: number): string {
  return `Sprint ${number} · ${year}`;
}

// ---------------------------------------------------------------------------
// Períodos de un roadmap
// ---------------------------------------------------------------------------

/**
 * Granularidad del período que cubre un roadmap.
 *
 * `quarter` sigue siendo el ancla en los tres casos: para un semestre es el
 * trimestre en que arranca (Q1 = primer semestre, Q3 = segundo), y para un año
 * es Q1. Así el período queda determinado por datos que ya existen, sin inventar
 * una segunda forma de decir lo mismo.
 */
export type PeriodType = "QUARTER" | "HALF" | "YEAR";

/** Cuántos trimestres cubre cada granularidad. */
const PERIOD_QUARTERS: Record<PeriodType, number> = {
  QUARTER: 1,
  HALF: 2,
  YEAR: 4,
};

const QUARTER_INDEX: Record<string, number> = { Q1: 0, Q2: 1, Q3: 2, Q4: 3 };

/**
 * Rango de fechas de un período, a día completo y en **horario argentino**.
 *
 * Se calcula y no se escribe: que las fechas de un roadmap contradigan su
 * trimestre —un "Q3" que arranca en junio— fue un bug real, y la única forma de
 * que no vuelva es que nadie las tipee.
 *
 * El fin es el último día del período, no el primero del siguiente. Con el
 * primero del siguiente, dos roadmaps consecutivos compartirían un día y la
 * búsqueda del roadmap vigente encontraría dos.
 */
export function periodRange(
  year: number,
  quarter: string,
  periodType: PeriodType = "QUARTER"
): { startDate: Date; endDate: Date } {
  const desde = QUARTER_INDEX[quarter] ?? 0;
  const meses = PERIOD_QUARTERS[periodType] * 3;
  const primerMes = desde * 3;
  /*
    Medianoche argentina y no UTC. Todo el resto de la aplicación arma las
    fechas así —`fromDateInput` usa el desfase de Argentina—, y mezclarlo con
    UTC corría el día: un Q3 armado en UTC se mostraba arrancando el 30 de
    junio, porque al pasarlo a horario local caía tres horas antes.
  */
  const ultimoDia = new Date(Date.UTC(year, primerMes + meses, 0)).getUTCDate();
  const mes = (m: number) => String(m + 1).padStart(2, "0");
  const finMes = primerMes + meses - 1;
  return {
    startDate: new Date(`${year}-${mes(primerMes)}-01T00:00:00${AR_OFFSET}`),
    // Día 0 del mes siguiente al último = último día del período.
    endDate: new Date(
      `${year}-${mes(finMes)}-${String(ultimoDia).padStart(2, "0")}T00:00:00${AR_OFFSET}`
    ),
  };
}

/**
 * Trimestres de arranque válidos para cada granularidad. Un semestre sólo puede
 * empezar en Q1 o Q3; un año, en Q1.
 */
export function validAnchors(periodType: PeriodType): string[] {
  if (periodType === "YEAR") return ["Q1"];
  if (periodType === "HALF") return ["Q1", "Q3"];
  return ["Q1", "Q2", "Q3", "Q4"];
}

/** Etiqueta del período: "Q3 2026", "1er semestre 2026", "Año 2026". */
export function periodLabel(
  year: number,
  quarter: string,
  periodType: PeriodType = "QUARTER"
): string {
  if (periodType === "YEAR") return `Year ${year}`;
  if (periodType === "HALF") {
    return `${quarter === "Q1" ? "1er" : "2do"} semestre ${year}`;
  }
  return `${quarter} ${year}`;
}

/** true si dos rangos comparten al menos un día. */
export function rangesOverlap(
  a: { startDate: Date; endDate: Date },
  b: { startDate: Date; endDate: Date }
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

// ---------------------------------------------------------------------------
// Período de compromiso de un proyecto
// ---------------------------------------------------------------------------

/**
 * Granularidad del período de compromiso. Hoy sólo trimestre; Product anticipó
 * intervalos más cortos, que entran como un valor más acá y en el enum de la
 * base, con su forma de texto en `parseCommitPeriod`.
 */
export type CommitPeriodKind = "QUARTER";

export interface CommitPeriod {
  kind: CommitPeriodKind;
  start: Date;
  end: Date;
}

const COMMIT_QUARTER_RE = /^(\d{4})-(Q[1-4])$/;

/**
 * Lee la forma de texto de un período —`"2026-Q4"`— y devuelve su tipo y su
 * rango, o `null` si no la reconoce. Es la única forma que viaja: en el
 * formulario, en el filtro de la URL y en el MCP.
 *
 * El rango sale de `periodRange`, así un Q4 de compromiso y un roadmap de Q4
 * empiezan y terminan el mismo día.
 */
export function parseCommitPeriod(text: string): CommitPeriod | null {
  const m = COMMIT_QUARTER_RE.exec(text.trim().toUpperCase());
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 2000 || year > 2100) return null;
  const { startDate, endDate } = periodRange(year, m[2], "QUARTER");
  return { kind: "QUARTER", start: startDate, end: endDate };
}

/** Año y trimestre del inicio de un período, leídos en horario argentino. */
function commitYearQuarter(start: Date): { year: number; quarter: string } {
  const [y, mo] = toDateInputValue(start).split("-").map(Number);
  return { year: y, quarter: `Q${Math.floor((mo - 1) / 3) + 1}` };
}

/** Forma de texto de un período guardado: `"2026-Q4"`. */
export function commitPeriodCode(kind: CommitPeriodKind, start: Date): string {
  void kind;
  const { year, quarter } = commitYearQuarter(start);
  return `${year}-${quarter}`;
}

/** Etiqueta visible de un período guardado: `"Q4 2026"`. */
export function commitPeriodLabel(kind: CommitPeriodKind, start: Date): string {
  void kind;
  const { year, quarter } = commitYearQuarter(start);
  return periodLabel(year, quarter, "QUARTER");
}

/**
 * Opciones del selector: los trimestres del año anterior al actual hasta dos
 * años adelante. Se generan y no se cargan, porque el pedido es un rótulo y no
 * un catálogo.
 *
 * Si el proyecto ya tiene un período fuera de ese rango, se agrega igual: sin
 * él, editar cualquier otro campo lo borraría en silencio.
 */
export function commitPeriodOptions(
  today: Date = new Date(),
  current?: string | null
): { value: string; label: string }[] {
  const year = Number(toDateInputValue(today).slice(0, 4));
  current = current?.trim().toUpperCase();
  const codes: string[] = [];
  for (let y = year - 1; y <= year + 2; y++) {
    for (const q of ["Q1", "Q2", "Q3", "Q4"]) codes.push(`${y}-${q}`);
  }
  if (current && parseCommitPeriod(current) && !codes.includes(current)) {
    codes.push(current);
    codes.sort();
  }
  return codes.map((value) => {
    const [y, q] = value.split("-");
    return { value, label: periodLabel(Number(y), q, "QUARTER") };
  });
}

// ---------------------------------------------------------------------------
// Embudo de demanda
// ---------------------------------------------------------------------------

/**
 * Puntaje de un pedido: la suma del peso de su impacto y de su urgencia, o sea
 * un valor entre 2 y 6. `null` mientras falte alguno de los dos.
 *
 * Se calcula y no se escribe. En la planilla de la que viene este proceso hay
 * cuarenta y seis filas con puntaje `0`, que no significa "vale poco" sino que
 * nadie lo evaluó: un campo que se escribe a mano termina diciendo dos cosas
 * distintas con el mismo número.
 */
export function demandScore(
  impact: ImpactName | null | undefined,
  urgency: UrgencyName | null | undefined
): number | null {
  if (!impact || !urgency) return null;
  return LEVEL_WEIGHT[impact] + LEVEL_WEIGHT[urgency];
}

/**
 * Prioridad derivada del puntaje: P1 con 5 o 6, P2 con 3 o 4, P3 con 2.
 *
 * Los cortes están acá y no en la base a propósito: son una política de
 * priorización y van a cambiar más seguido que el modelo.
 */
export function demandPriority(
  score: number | null | undefined
): DemandPriorityName | null {
  if (score == null) return null;
  if (score >= 5) return "P1";
  if (score >= 3) return "P2";
  return "P3";
}

/** Un pedido sin los dos niveles no tiene puntaje, y por lo tanto no compite. */
export function isUnevaluated(item: {
  impact: ImpactName | null;
  urgency: UrgencyName | null;
}): boolean {
  return !item.impact || !item.urgency;
}

/**
 * Un pedido declara impacto cuando nombra un OKR o un KPI. Los que no, entran
 * igual —exigirlo dejaba afuera tres de cada cuatro pedidos reales— pero se
 * ordenan detrás y se muestran etiquetados.
 */
export function hasDeclaredImpact(item: {
  okrRef: string | null;
  kpiNote: string | null;
}): boolean {
  return Boolean(item.okrRef?.trim() || item.kpiNote?.trim());
}

/**
 * Si la estimación acordada se alejó de la propuesta lo suficiente como para
 * tener que explicarlo: el doble o la mitad, por defecto.
 *
 * Sin propuesta no hay brecha que justificar —el agente pudo no haber corrido—
 * y una propuesta de cero horas tampoco la tiene, porque no hay razón contra
 * qué compararla.
 */
export function estimationGapNeedsReason(
  agreedHours: number,
  agentHours: number | null | undefined,
  ratio: number = ESTIMATION_GAP_RATIO
): boolean {
  if (agentHours == null || agentHours <= 0 || agreedHours <= 0) return false;
  return agreedHours >= agentHours * ratio || agreedHours <= agentHours / ratio;
}
