/**
 * El trabajo agéntico como ramas de git, en serio y no por metáfora: cada ticket
 * sale de `main` cuando un agente lo arranca y vuelve cuando se mergea.
 *
 * En un equipo que trabaja con agentes la unidad de paralelismo no es la
 * persona sino la sesión: una persona opera varias a la vez, y lo que se agota
 * no es su tiempo de construir sino su tiempo de mirar —aprobar un plan, revisar
 * un PR—. Por eso esta vista mide al revés que la de proyectos: más de un ticket
 * en vuelo por operador es palanca, no dispersión, y lo que se vigila es cuánto
 * del ciclo se va esperando revisión.
 *
 * No sabe nada del orquestador. Lee los dos rastros que cualquier agente que
 * opere por el servidor MCP de Roadmap IT ya deja: las transiciones de estado —el
 * ciclo `platform-flow` pone IN_PROGRESS al arrancar, IN_REVIEW al abrir el PR
 * y COMPLETED al cerrar— y la bitácora del agente.
 *
 * Tiempo en milisegundos. Edge-safe: sin Prisma ni `server-only`.
 */

export type Stage = "build" | "review" | "blocked" | "parked";

export type TicketInput = {
  id: string;
  code: string | null;
  title: string;
  projectId: string;
  projectName: string;
  /** Estado actual: manda cuando las transiciones no alcanzan a explicarlo. */
  status: string;
  owner: { id: string; name: string } | null;
  /** Cambios de estado, del más viejo al más nuevo. */
  transitions: { at: number; to: string }[];
  /** Entradas de la bitácora del agente. */
  agentNotes: number[];
  /** Cierre real, para cuando el estado es terminal y falta la transición. */
  completedAt: number | null;
};

export type TicketSegment = { from: number; to: number; stage: Stage };

export type Ticket = {
  id: string;
  code: string | null;
  title: string;
  projectId: string;
  projectName: string;
  owner: { id: string; name: string } | null;
  color: number;
  lane: number;
  start: number;
  end: number;
  open: boolean;
  merged: boolean;
  cancelled: boolean;
  stage: Stage | null;
  segments: TicketSegment[];
  notes: number[];
  /** Veces que volvió de revisión a construcción. */
  rework: number;
  reviewMs: number;
  /** Lo movió un agente, está en construcción y no deja rastro hace más de `STALL_MS`. */
  stalled: boolean;
  /** Tiene al menos una entrada de bitácora: lo movió un agente. */
  agentic: boolean;
  /** Empezó antes de la ventana. */
  clipped: boolean;
};

export type DayStats = {
  day: string;
  start: number;
  end: number;
  building: number;
  review: number;
  merged: number;
  /** Personas con al menos un ticket en construcción ese día. */
  operators: number;
  /** Tickets en construcción por operador: la palanca del día. */
  perOperator: number | null;
};

export type AgenticKpis = {
  inFlight: number;
  inReview: number;
  oldestReviewMs: number | null;
  merged7d: number;
  medianCycleMs: number | null;
  /** Parte del ciclo de lo mergeado que se fue esperando revisión. */
  reviewShare: number | null;
  reworkRate: number | null;
  leverage: number | null;
  stalled: number;
};

export type AgenticLayout = {
  now: number;
  windowStart: number;
  tickets: Ticket[];
  lanes: number;
  days: DayStats[];
  kpis: AgenticKpis;
  projects: { id: string; name: string; color: number }[];
  /** Tickets abiertos sin ninguna transición: no se pueden ubicar y se declaran. */
  untraceable: number;
};

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** Un agente que construye y no deja rastro en dos días no está construyendo. */
export const STALL_MS = 2 * DAY;

const STAGE: Record<string, Stage | "end" | undefined> = {
  IN_PROGRESS: "build",
  IN_REVIEW: "review",
  BLOCKED: "blocked",
  NOT_STARTED: "parked",
  PLANNED: "parked",
  COMPLETED: "end",
  CANCELLED: "end",
};
const TERMINAL = new Set(["COMPLETED", "CANCELLED"]);

const median = (xs: number[]) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Traza de un ticket a partir de sus transiciones. `null` si nunca arrancó. */
function trace(t: TicketInput, now: number) {
  const segments: TicketSegment[] = [];
  let start: number | null = null;
  let current: { stage: Stage; from: number } | null = null;
  let closedAt: number | null = null;
  let rework = 0;
  let lastStage: Stage | null = null;

  for (const tr of t.transitions) {
    const next = STAGE[tr.to];
    if (!next) continue;
    // Lo que todavía no arrancó no abre rama.
    if (start === null && (next === "parked" || next === "end")) continue;
    if (start === null) start = tr.at;

    if (current) segments.push({ stage: current.stage, from: current.from, to: tr.at });
    if (next === "end") {
      current = null;
      closedAt = tr.at;
    } else {
      if (lastStage === "review" && next === "build") rework += 1;
      current = { stage: next, from: tr.at };
      closedAt = null;
      lastStage = next;
    }
  }

  // Sin transiciones no hay ciclo que dibujar: lo importado o lo que se movió
  // antes de que existiera la auditoría. Sus fechas dicen cuándo se planeó, no
  // cuándo arrancó nadie, y dibujarlo inventaba esperas de ochenta días.
  if (start === null) return null;

  // El estado actual manda si las transiciones quedaron cortas.
  if (TERMINAL.has(t.status) && closedAt === null) {
    closedAt = Math.max(t.completedAt ?? now, current?.from ?? start);
    if (current) segments.push({ stage: current.stage, from: current.from, to: closedAt });
    current = null;
  }
  if (current) segments.push({ stage: current.stage, from: current.from, to: now });

  const end = closedAt ?? now;
  return {
    start,
    end,
    open: closedAt === null,
    segments: segments.filter((s) => s.to > s.from),
    rework,
    stage: current?.stage ?? null,
  };
}

/** Medianoche local de un instante, con un desfasaje fijo respecto de UTC. */
const dayStart = (ms: number, offsetMin: number) => {
  const shifted = ms + offsetMin * 60_000;
  return shifted - (((shifted % DAY) + DAY) % DAY) - offsetMin * 60_000;
};
const ymd = (ms: number, offsetMin: number) =>
  new Date(ms + offsetMin * 60_000).toISOString().slice(0, 10);

export function buildAgenticLayout(input: {
  tickets: TicketInput[];
  now: number;
  windowDays: number;
  /** Desfasaje de la zona horaria en minutos: -180 para Buenos Aires. */
  offsetMinutes: number;
}): AgenticLayout {
  const { now, windowDays, offsetMinutes } = input;
  const today0 = dayStart(now, offsetMinutes);
  const windowStart = today0 - (windowDays - 1) * DAY;

  const projectNames = new Map<string, string>();
  for (const t of input.tickets) projectNames.set(t.projectId, t.projectName);
  const projects = [...projectNames.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([id, name], color) => ({ id, name, color }));
  const colorOf = new Map(projects.map((p) => [p.id, p.color]));

  let untraceable = 0;
  const drafts: Omit<Ticket, "lane">[] = [];
  for (const t of input.tickets) {
    const tr = trace(t, now);
    if (!tr) {
      if (!TERMINAL.has(t.status) && t.status !== "NOT_STARTED" && t.status !== "PLANNED") untraceable += 1;
      continue;
    }
    if (tr.end < windowStart) continue;

    const lastTrace = Math.max(
      tr.start,
      ...t.transitions.map((x) => x.at),
      ...t.agentNotes
    );
    drafts.push({
      id: t.id,
      code: t.code,
      title: t.title,
      projectId: t.projectId,
      projectName: t.projectName,
      owner: t.owner,
      color: colorOf.get(t.projectId) ?? 0,
      start: tr.start,
      end: tr.end,
      open: tr.open,
      merged: !tr.open && t.status === "COMPLETED",
      cancelled: !tr.open && t.status === "CANCELLED",
      stage: tr.stage,
      segments: tr.segments,
      notes: t.agentNotes.filter((n) => n >= Math.max(windowStart, tr.start) && n <= tr.end),
      rework: tr.rework,
      reviewMs: tr.segments
        .filter((s) => s.stage === "review")
        .reduce((a, s) => a + (s.to - s.from), 0),
      // Sólo una sesión de agente se cuelga; una persona que tarda no.
      stalled: tr.open && tr.stage === "build" && t.agentNotes.length > 0 && now - lastTrace > STALL_MS,
      agentic: t.agentNotes.length > 0,
      clipped: tr.start < windowStart,
    });
  }

  // Carriles: el menor libre, con una hora de aire para que una unión y la
  // salida siguiente no se encimen en el mismo punto.
  drafts.sort((a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id));
  const laneEnd: number[] = [];
  const tickets: Ticket[] = drafts.map((d) => {
    let lane = laneEnd.findIndex((e) => e + HOUR < d.start);
    if (lane === -1) lane = laneEnd.length;
    laneEnd[lane] = d.end;
    return { ...d, lane };
  });

  const days: DayStats[] = [];
  for (let s = today0; s >= windowStart; s -= DAY) {
    const e = s + DAY;
    const overlaps = (stage: Stage) =>
      tickets.filter((t) => t.segments.some((g) => g.stage === stage && g.from < e && g.to > s));
    const building = overlaps("build");
    const operators = new Set(building.map((t) => t.owner?.id).filter(Boolean)).size;
    days.push({
      day: ymd(s, offsetMinutes),
      start: s,
      end: e,
      building: building.length,
      review: overlaps("review").length,
      merged: tickets.filter((t) => t.merged && t.end >= s && t.end < e).length,
      operators,
      perOperator: operators > 0 ? Math.round((building.length / operators) * 10) / 10 : null,
    });
  }

  const open = tickets.filter((t) => t.open);
  const inFlight = open.filter((t) => t.stage === "build");
  const inReview = open.filter((t) => t.stage === "review");
  const merged = tickets.filter((t) => t.merged && t.end >= windowStart);
  const cycles = merged.map((t) => t.end - t.start);
  const totalCycle = cycles.reduce((a, b) => a + b, 0);
  const flightOwners = new Set(inFlight.map((t) => t.owner?.id).filter(Boolean)).size;

  const kpis: AgenticKpis = {
    inFlight: inFlight.length,
    inReview: inReview.length,
    oldestReviewMs:
      inReview.length > 0
        ? Math.max(...inReview.map((t) => now - t.segments[t.segments.length - 1].from))
        : null,
    merged7d: merged.filter((t) => t.end >= now - 7 * DAY).length,
    medianCycleMs: median(cycles),
    reviewShare:
      totalCycle > 0
        ? Math.round((merged.reduce((a, t) => a + t.reviewMs, 0) / totalCycle) * 100) / 100
        : null,
    reworkRate:
      merged.length > 0
        ? Math.round((merged.filter((t) => t.rework > 0).length / merged.length) * 100) / 100
        : null,
    leverage: flightOwners > 0 ? Math.round((inFlight.length / flightOwners) * 10) / 10 : null,
    stalled: open.filter((t) => t.stalled).length,
  };

  // La leyenda nombra sólo lo que se dibujó; el color ya quedó fijado por nombre.
  const drawn = new Set(tickets.map((t) => t.projectId));

  return {
    now,
    windowStart,
    tickets,
    lanes: laneEnd.length,
    days,
    kpis,
    projects: projects.filter((p) => drawn.has(p.id)),
    untraceable,
  };
}
