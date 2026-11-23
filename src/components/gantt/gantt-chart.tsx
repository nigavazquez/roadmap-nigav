"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  isWeekend,
} from "date-fns";
import { enUS } from "date-fns/locale";
import { AlertTriangle, ChevronDown, ChevronRight, Flag } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_TONE } from "@/config/enums";
import { TaskDetailOpener } from "@/components/tasks/task-detail-opener";

export interface GanttRow {
  id: string;
  parentRowId: string | null;
  label: string;
  kind: "project" | "phase" | "task" | "milestone" | "person";
  depth: number;
  start: string | null; // YMD (propia)
  end: string | null; // YMD (propia)
  /** Fechas comprometidas originalmente, para medir la deriva. */
  baselineStart?: string | null;
  baselineEnd?: string | null;
  point: string | null; // YMD (hitos)
  progress: number;
  status: string;
  /** Responsable de la tarea, para verlo sin abrir el proyecto. */
  ownerName?: string | null;
  /**
   * Si la tarea tiene subtareas. Viene del dato y no se infiere del árbol de
   * filas, porque la vista por persona aplana el árbol y ahí una tarea padre
   * quedaría pasando por hoja.
   */
  hasSubtasks?: boolean;
  /** A dónde lleva la fila. Para proyectos y fases: navega. */
  href?: string;
  /**
   * Si la fila es una tarea, su id. La etiqueta abre el detalle **en el Gantt**
   * en vez de navegar: lo que se quiere al ver que algo se corrió es mirarlo,
   * no perder el gráfico.
   */
  taskId?: string;
}

/** Escalas disponibles. El ancho de día fijo obligaba a scrollear un roadmap
 *  anual a lo largo de ~10.000 px. */
const ZOOMS = {
  day: { label: "Day", dayW: 28 },
  week: { label: "Week", dayW: 10 },
  month: { label: "Month", dayW: 4 },
} as const;
type ZoomKey = keyof typeof ZOOMS;

const LEFT_W = 340;
const ROW_H = 42;
const DUE_SOON_DAYS = 7;

/*
  Paleta de las barras. Apunta a los tonos del sistema (ver globals.css) y no a
  la paleta cruda de Tailwind: antes esto era una segunda paleta con su propio
  índigo, y la misma tarea salía de un color en el Gantt y de otro en la lista.
*/
const BAR = {
  neutral: { fill: "bar-neutral", track: "bar-track-neutral" },
  progress: { fill: "bar-progress", track: "bar-track-progress" },
  info: { fill: "bar-info", track: "bar-track-info" },
  review: { fill: "bar-review", track: "bar-track-review" },
  warning: { fill: "bar-warning", track: "bar-track-warning" },
  danger: { fill: "bar-danger", track: "bar-track-danger" },
  success: { fill: "bar-success", track: "bar-track-success" },
  cancelled: { fill: "bar-cancelled", track: "bar-track-cancelled" },
} as const;
type Tone = keyof typeof BAR;

/**
 * Ocho matices repartidos por la rueda, apagados a propósito. Ver los tokens
 * `--phase-*` en globals.css por qué no son los tonos semánticos.
 *
 * Van en par: la barra de una tarea al 0% de avance es **pista pura** —el
 * relleno tiene ancho cero—, así que teñir sólo el relleno no se vería, que es
 * justo el caso de un proyecto recién instanciado.
 */
const PHASE_BAR = [
  { fill: "bar-phase-0", track: "bar-track-phase-0" },
  { fill: "bar-phase-1", track: "bar-track-phase-1" },
  { fill: "bar-phase-2", track: "bar-track-phase-2" },
  { fill: "bar-phase-3", track: "bar-track-phase-3" },
  { fill: "bar-phase-4", track: "bar-track-phase-4" },
  { fill: "bar-phase-5", track: "bar-track-phase-5" },
  { fill: "bar-phase-6", track: "bar-track-phase-6" },
  { fill: "bar-phase-7", track: "bar-track-phase-7" },
] as const;

/*
  El tono y la etiqueta de cada estado salen de `@/config/enums`, que es donde
  viven para toda la aplicación. Acá había dos copias locales, idénticas en el
  tono y a medio traducir en la etiqueta: por eso este gráfico seguía diciendo
  «Planificado» y «Completado» cuando el resto de la interfaz ya estaba en
  inglés. Una copia no se traduce, se borra.
*/
const STATUS_TONE: Record<string, Tone> = PROJECT_STATUS_TONE;
const STATUS_LABEL: Record<string, string> = PROJECT_STATUS_LABELS;

// Estados que "cuentan" como cerrados (no generan warning por vencimiento).
const CLOSED = new Set(["COMPLETED", "CANCELLED"]);

function parseYMD(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function deriveStatus(counts: Record<string, number>): string {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) return "NOT_STARTED";
  if ((counts.BLOCKED ?? 0) > 0) return "BLOCKED";
  if ((counts.COMPLETED ?? 0) === total) return "COMPLETED";
  if ((counts.CANCELLED ?? 0) === total) return "CANCELLED";
  const active = (counts.IN_PROGRESS ?? 0) + (counts.IN_REVIEW ?? 0) + (counts.COMPLETED ?? 0);
  return active > 0 ? "IN_PROGRESS" : "PLANNED";
}

export interface GanttDependency {
  fromId: string;
  toId: string;
  lagDays: number;
}

export interface GanttSprint {
  id: string;
  name: string;
  start: string; // YMD
  end: string; // YMD
}

/**
 * Etiqueta de fila: enlace cuando la fila tiene destino, texto plano cuando no.
 * Evita repetir el ternario en los dos lugares donde se dibuja el label.
 */
function LabelLink({
  href,
  taskId,
  className,
  title,
  children,
}: {
  href?: string;
  taskId?: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
}) {
  // Una tarea abre su detalle sin salir del Gantt; un proyecto o una fase
  // navegan, porque su contenido es toda una pantalla.
  if (taskId) {
    return (
      <TaskDetailOpener taskId={taskId} className={className} title={title}>
        {children}
      </TaskDetailOpener>
    );
  }
  if (!href) {
    return (
      <span className={className} title={title}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={cn(className, "hover:underline")} title={title}>
      {children}
    </Link>
  );
}

export function GanttChart({
  rows,
  todayYMD,
  dependencies = [],
  sprints = [],
}: {
  rows: GanttRow[];
  todayYMD: string;
  dependencies?: GanttDependency[];
  sprints?: GanttSprint[];
}) {
  const today = parseYMD(todayYMD);
  const [zoom, setZoom] = useState<ZoomKey>("day");

  /*
    Las flechas de precedencia, en un proceso largo, se vuelven una maraña: 67
    dependencias sobre nueve meses son 67 líneas cruzando la pantalla, y el
    dibujo tapa justo lo que hay que leer.

    No se resuelve escondiéndolas —la precedencia es la mitad de para qué existe
    un Gantt— sino bajándolas de volumen: quedan de fondo, apagadas, y se
    encienden las de la fila que se está mirando. El resto se apaga todavía más,
    así se sigue una cadena sin perderla entre las demás.

    El interruptor queda igual, para el caso de leer sólo las barras.
  */
  const [showDeps, setShowDeps] = useState(true);
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  /**
   * La fila señalada y sus vecinas directas en la cadena.
   *
   * Encender la flecha no alcanza para seguir una precedencia: en un proceso
   * largo la predecesora puede estar quince filas más arriba y a tres meses de
   * distancia, y el ojo se pierde igual. Lo que hay que poder ver es **de dónde
   * viene y a dónde va esta tarea**, así que se apaga todo lo demás y quedan
   * las barras de la cadena.
   *
   * Un salto y no la cadena entera: con dos saltos vuelve a encenderse media
   * pantalla y no se resuelve nada.
   */
  const chainRows = useMemo(() => {
    if (hoveredRow === null) return null;
    const s = new Set<string>([hoveredRow]);
    for (const d of dependencies) {
      const from = `t-${d.fromId}`;
      const to = `t-${d.toId}`;
      if (from === hoveredRow) s.add(to);
      if (to === hoveredRow) s.add(from);
    }
    return s;
  }, [hoveredRow, dependencies]);
  const dayW = ZOOMS[zoom].dayW;

  const { hasChildren, childCount } = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of rows) {
      if (r.parentRowId) count.set(r.parentRowId, (count.get(r.parentRowId) ?? 0) + 1);
    }
    return {
      hasChildren: (id: string) => count.has(id),
      childCount: (id: string) => count.get(id) ?? 0,
    };
  }, [rows]);

  // Fechas efectivas: propias + roll-up de descendientes.
  const eff = useMemo(() => {
    const map = new Map<string, { s: Date | null; e: Date | null }>();
    for (const r of rows) {
      map.set(r.id, { s: r.start ? parseYMD(r.start) : null, e: r.end ? parseYMD(r.end) : null });
    }
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (!r.parentRowId) continue;
      const cur = map.get(r.id)!;
      const par = map.get(r.parentRowId);
      if (!par) continue;
      if (cur.s && (!par.s || cur.s < par.s)) par.s = cur.s;
      if (cur.e && (!par.e || cur.e > par.e)) par.e = cur.e;
    }
    return map;
  }, [rows]);

  // Estado efectivo: proyecto/tarea-hoja = propio; fase/frente = roll-up de sus
  // tareas hoja descendientes.
  const effStatus = useMemo(() => {
    const counts = new Map<string, Record<string, number>>();
    for (const r of rows) counts.set(r.id, {});
    for (const r of rows) {
      if (!hasChildren(r.id) && r.kind === "task") {
        const c = counts.get(r.id)!;
        c[r.status] = (c[r.status] ?? 0) + 1;
      }
    }
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (!r.parentRowId) continue;
      const cur = counts.get(r.id)!;
      const par = counts.get(r.parentRowId);
      if (!par) continue;
      for (const [k, v] of Object.entries(cur)) par[k] = (par[k] ?? 0) + v;
    }
    const out = new Map<string, string>();
    for (const r of rows) {
      if (r.kind === "project" || r.kind === "milestone") out.set(r.id, r.status || "NOT_STARTED");
      else if (hasChildren(r.id)) out.set(r.id, deriveStatus(counts.get(r.id)!));
      else out.set(r.id, r.status || "NOT_STARTED");
    }
    return out;
  }, [rows, hasChildren]);

  // Warning por severidad (vencido/bloqueado = alto; por vencer/en riesgo = medio).
  const warningFor = (row: GanttRow) => {
    if (row.kind === "milestone") {
      if (row.status === "COMPLETED") return null;
      if (row.point) {
        const d = differenceInCalendarDays(parseYMD(row.point), today);
        if (d < 0) return { sev: "high" as const, label: `Milestone overdue by ${-d} d` };
        if (d <= DUE_SOON_DAYS) return { sev: "med" as const, label: `Milestone in ${d} d` };
      }
      if (row.status === "DELAYED") return { sev: "high" as const, label: "Milestone delayed" };
      return null;
    }
    const st = effStatus.get(row.id) ?? "NOT_STARTED";
    if (CLOSED.has(st)) return null;
    if (st === "BLOCKED")
      return { sev: "high" as const, label: PROJECT_STATUS_LABELS.BLOCKED };
    const e = eff.get(row.id)?.e;
    if (e) {
      const d = differenceInCalendarDays(e, today);
      if (d < 0) return { sev: "high" as const, label: `Overdue by ${-d} d` };
      if (d <= DUE_SOON_DAYS) return { sev: "med" as const, label: `Due in ${d} d` };
    }
    if (st === "AT_RISK") return { sev: "med" as const, label: "At risk" };
    return null;
  };

  // Por defecto: todo expandido; los proyectos se muestran como bandas de grupo.
  // Las fases arrancan colapsadas: con todo desplegado son 225 filas y ~9.400
  // px de alto, así que al abrir el Gantt sólo se veían los primeros proyectos.
  // Los proyectos quedan abiertos, que es la vista útil de entrada.
  /*
    Color por fase.

    El color de la barra codifica el estado y eso no se toca: rojo es bloqueado,
    ámbar es riesgo, y en un proceso de ocho meses es lo primero que hay que
    ver. Pero mientras todo está por empezar el estado no dice nada —las 47
    etapas salen todas grises— y ahí el color queda libre para agrupar.

    Entonces: **la fase tiñe, el estado manda**. Una fila que no arrancó toma el
    color de su fase; en cuanto pasa a cualquier otro estado gana el semántico.
    El color de fase es la posición de reposo, no una capa por encima.

    El índice sale del orden de las fases en el proyecto, no de un hash del
    nombre: dos proyectos del mismo proceso tienen que verse igual, y un hash
    haría que "SOURCING" cambiara de color al renombrar la fase.
  */
  const phaseIndexById = useMemo(() => {
    const m = new Map<string, number>();
    let i = 0;
    for (const r of rows) {
      if (r.kind === "phase") m.set(r.id, i++ % PHASE_BAR.length);
    }
    return m;
  }, [rows]);

  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);

  const phaseBarFor = useCallback(
    (row: GanttRow): (typeof PHASE_BAR)[number] | null => {
      // El estado, cuando dice algo, gana.
      const st = effStatus.get(row.id) ?? row.status;
      if (st !== "NOT_STARTED") return null;
      // Sube hasta la fase. Una subtarea por destino está dos niveles abajo.
      let cur: GanttRow | undefined = row;
      const visto = new Set<string>();
      while (cur && !visto.has(cur.id)) {
        visto.add(cur.id);
        const idx = phaseIndexById.get(cur.id);
        if (idx !== undefined) return PHASE_BAR[idx];
        cur = cur.parentRowId ? rowById.get(cur.parentRowId) : undefined;
      }
      return null;
    },
    [effStatus, phaseIndexById, rowById]
  );

  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(rows.filter((r) => r.kind === "phase").map((r) => r.id))
  );
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const expandAll = () => setCollapsed(new Set());
  const collapseAll = () =>
    setCollapsed(new Set(rows.filter((r) => hasChildren(r.id)).map((r) => r.id)));

  const visibleRows = useMemo(() => {
    const out: GanttRow[] = [];
    let hideBelow: number | null = null;
    for (const r of rows) {
      if (hideBelow !== null && r.depth > hideBelow) continue;
      hideBelow = null;
      out.push(r);
      if (collapsed.has(r.id) && hasChildren(r.id)) hideBelow = r.depth;
    }
    return out;
  }, [rows, collapsed, hasChildren]);

  const range = useMemo(() => {
    const dates: Date[] = [];
    for (const r of rows) {
      if (r.start) dates.push(parseYMD(r.start));
      if (r.end) dates.push(parseYMD(r.end));
      if (r.point) dates.push(parseYMD(r.point));
    }
    if (dates.length === 0) return null;
    const min = new Date(Math.min(...dates.map((d) => d.getTime())));
    const max = new Date(Math.max(...dates.map((d) => d.getTime())));
    return { start: addDays(min, -3), end: addDays(max, 3) };
  }, [rows]);

  // Al montar, centrar el scroll horizontal del timeline en el día de hoy.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !range) return;
    const tLeft = differenceInCalendarDays(today, range.start) * dayW + dayW / 2;
    el.scrollLeft = Math.max(0, LEFT_W + tLeft - el.clientWidth / 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, todayYMD]);

  if (!range) {
    return (
      <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Nothing with dates to show on the Gantt. Enter planned dates on projects and tasks.
      </p>
    );
  }

  const days = eachDayOfInterval({ start: range.start, end: range.end });

  /** Trabajo real y abierto: una tarea hoja, sin cerrar. */
  const isLeafWork = (r: GanttRow) =>
    r.kind === "task" &&
    !CLOSED.has(r.status) &&
    !(r.hasSubtasks ?? childCount(r.id) > 0);
  const timelineW = days.length * dayW;
  const offset = (d: Date) => differenceInCalendarDays(d, range.start) * dayW;
  const todayLeft = differenceInCalendarDays(today, range.start) * dayW + dayW / 2;

  // Semanas ISO agrupadas, para la escala "semana".
  const weekSegments: { key: string; label: string; width: number }[] = [];
  for (const d of days) {
    const key = `${format(d, "RRRR")}-${format(d, "II")}`;
    const last = weekSegments[weekSegments.length - 1];
    if (last && last.key === key) last.width += dayW;
    // "sem 34" y no "S34": con la franja de sprints arriba, "S17" ya significa
    // Sprint 17 y dos numeraciones con la misma inicial se confunden.
    else weekSegments.push({ key, label: `sem ${format(d, "II")}`, width: dayW });
  }

  /**
   * Cuántas tareas hay abiertas cada día: las que tienen rango, cuyo rango
   * contiene ese día, y que no están cerradas. Es la lectura que el árbol no
   * da —ahí la superposición queda repartida entre fases y proyectos— y la que
   * responde si se están haciendo demasiadas cosas a la vez.
   *
   * Sólo cuentan las **hojas**: una tarea con subtareas no es trabajo en sí
   * misma, así que contarla junto a sus hijas suma dos veces lo mismo.
   */
  const wip = days.map((d) => {
    let n = 0;
    for (const r of rows) {
      if (!isLeafWork(r)) continue;
      const span = eff.get(r.id);
      if (!span?.s || !span?.e) continue;
      if (span.s.getTime() <= d.getTime() && d.getTime() <= span.e.getTime()) n += 1;
    }
    return n;
  });
  const wipMax = Math.max(1, ...wip);

  /**
   * Trabajo simultáneo por fila agrupadora: mismo cálculo que la banda de
   * arriba pero restringido a los descendientes de la fila.
   *
   * Para una fila de persona es la lectura que importa —cuántas cosas tiene
   * abiertas al mismo tiempo— y va en el lugar donde hoy se dibuja una barra
   * resumen que, para una persona, no significa nada.
   */
  // Cálculo plano y no useMemo: va después del early return de `range`, y un
  // hook condicional rompe el orden de hooks. El costo es despreciable
  // (personas × días × tareas).
  const wipByRow = (() => {
    const childrenOf = new Map<string, string[]>();
    for (const r of rows) {
      if (!r.parentRowId) continue;
      childrenOf.set(r.parentRowId, [...(childrenOf.get(r.parentRowId) ?? []), r.id]);
    }
    const byId = new Map(rows.map((r) => [r.id, r]));

    const out = new Map<string, { perDay: number[]; max: number }>();
    for (const r of rows) {
      if (r.kind !== "person") continue;
      // Descendientes de la fila (una persona tiene sus tareas al ras).
      const stack = [...(childrenOf.get(r.id) ?? [])];
      const tasks: GanttRow[] = [];
      while (stack.length > 0) {
        const id = stack.pop()!;
        const node = byId.get(id);
        if (!node) continue;
        if (isLeafWork(node)) tasks.push(node);
        stack.push(...(childrenOf.get(id) ?? []));
      }
      const perDay = days.map((d) => {
        let n = 0;
        for (const t of tasks) {
          const span = eff.get(t.id);
          if (!span?.s || !span?.e) continue;
          if (span.s.getTime() <= d.getTime() && d.getTime() <= span.e.getTime()) n += 1;
        }
        return n;
      });
      out.set(r.id, { perDay, max: Math.max(0, ...perDay) });
    }
    return out;
  })();

  // Sprints recortados al rango visible del gráfico.
  const sprintBands = sprints
    .map((sp) => {
      const s0 = parseYMD(sp.start);
      const e0 = parseYMD(sp.end);
      const left = offset(s0);
      const width = (differenceInCalendarDays(e0, s0) + 1) * dayW;
      return {
        id: sp.id,
        name: sp.name,
        left,
        width,
        isCurrent: s0 <= today && today <= e0,
      };
    })
    .filter((b) => b.left + b.width > 0 && b.left < timelineW);

  const monthSegments: { label: string; width: number }[] = [];
  for (const d of days) {
    const label = format(d, "MMM yyyy", { locale: enUS });
    const last = monthSegments[monthSegments.length - 1];
    if (last && last.label === label) last.width += dayW;
    else monthSegments.push({ label, width: dayW });
  }

  const gridBg = `repeating-linear-gradient(to right, color-mix(in srgb, var(--border) 60%, transparent) 0 1px, transparent 1px ${dayW}px)`;

  /*
    Las palabras salen de `PROJECT_STATUS_LABELS` y no escritas a mano: era la
    tercera copia de los mismos ocho estados y la que quedó más desactualizada.
    El tono `danger` lo comparten dos situaciones —bloqueado y vencido—, así que
    ése es el único rótulo compuesto.
  */
  const legendItems: { tone: Tone; label: string }[] = [
    { tone: "success", label: PROJECT_STATUS_LABELS.COMPLETED },
    { tone: "progress", label: PROJECT_STATUS_LABELS.IN_PROGRESS },
    { tone: "review", label: PROJECT_STATUS_LABELS.IN_REVIEW },
    { tone: "warning", label: PROJECT_STATUS_LABELS.AT_RISK },
    { tone: "danger", label: `${PROJECT_STATUS_LABELS.BLOCKED} / overdue` },
    { tone: "info", label: PROJECT_STATUS_LABELS.PLANNED },
    { tone: "neutral", label: PROJECT_STATUS_LABELS.NOT_STARTED },
    { tone: "cancelled", label: PROJECT_STATUS_LABELS.CANCELLED },
  ];

  return (
    // El gráfico ocupa el alto disponible y scrollea adentro, no arrastrando la
    // página: así la barra horizontal y el encabezado quedan siempre visibles.
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
        <button type="button" onClick={expandAll} className="rounded-md border border-border px-2.5 py-1 font-medium text-foreground hover:bg-muted">
          Expand all
        </button>
        <button type="button" onClick={collapseAll} className="rounded-md border border-border px-2.5 py-1 font-medium text-foreground hover:bg-muted">
          Collapse all
        </button>
        <button
          type="button"
          onClick={() => setShowDeps((v) => !v)}
          aria-pressed={showDeps}
          className={cn(
            "rounded-md border px-2.5 py-1 font-medium",
            showDeps
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border text-foreground hover:bg-muted"
          )}
        >
          Dependencies
        </button>
        <div className="flex items-center gap-1" role="group" aria-label="Scale">
          {(Object.keys(ZOOMS) as ZoomKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setZoom(k)}
              aria-pressed={zoom === k}
              className={cn(
                "rounded-md border px-2.5 py-1 font-medium",
                zoom === k
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border text-foreground hover:bg-muted"
              )}
            >
              {ZOOMS[k].label}
            </button>
          ))}
        </div>
        <span className="hidden sm:inline">Click a phase or task to expand its subtasks.</span>
      </div>

      {/* Leyenda de estados */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        {legendItems.map((it) => (
          <span key={it.tone} className="flex items-center gap-1.5 text-muted-foreground">
            <span className={cn("h-3 w-4 rounded-sm", BAR[it.tone].fill)} />
            {it.label}
          </span>
        ))}
        <span className="flex items-center gap-1 text-muted-foreground">
          <AlertTriangle className="size-3.5 text-red-500" /> vencido / bloqueado
        </span>
        <span className="flex items-center gap-1 text-muted-foreground">
          <AlertTriangle className="size-3.5 text-amber-500" /> due soon / at risk
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span className="w-4 border-t-2 border-dashed border-red-500" /> slippage (due → today)
        </span>
      </div>

      {/*
        Antes era overflow-x-auto sobre el alto natural: la barra de scroll
        horizontal quedaba al pie de las 225 filas, fuera de la pantalla, y
        había que recorrer toda la página para llegar a ella. Ahora la ventana
        toma el alto que sobra (flex-1) y scrollea en los dos ejes acá adentro.
      */}
      <div
        ref={scrollRef}
        className="min-h-80 flex-1 overflow-auto rounded-lg border border-border"
      >
        <div style={{ minWidth: LEFT_W + timelineW }}>
          {/* Encabezado */}
          <div className="sticky top-0 z-40 flex border-b border-border bg-background">
            <div className="sticky left-0 z-50 shrink-0 border-r border-border bg-muted/50 px-3 py-1 text-xs font-semibold uppercase text-muted-foreground" style={{ width: LEFT_W }}>
              Item
            </div>
            <div className="bg-muted/50" style={{ width: timelineW }}>
              <div className="flex">
                {monthSegments.map((seg, i) => (
                  <div key={i} className="border-r border-border px-2 py-0.5 text-xs font-medium capitalize text-muted-foreground" style={{ width: seg.width }}>
                    {seg.label}
                  </div>
                ))}
              </div>
              {/*
                La segunda fila se adapta a la escala: con 10 px o 4 px por día
                los números se encimaban y no se leía nada. En semana se agrupa
                por semana y en mes se omite, porque el mes ya está arriba.
              */}
              {zoom === "day" && (
                <div className="flex border-t border-border">
                  {days.map((d) => (
                    <div key={d.toISOString()} className={cn("shrink-0 py-0.5 text-center text-2xs text-muted-foreground", isWeekend(d) && "bg-muted")} style={{ width: dayW }}>
                      {format(d, "d")}
                    </div>
                  ))}
                </div>
              )}
              {zoom === "week" && (
                <div className="flex border-t border-border">
                  {weekSegments.map((seg) => (
                    <div key={seg.key} className="shrink-0 border-r border-border/60 py-0.5 text-center text-2xs text-muted-foreground" style={{ width: seg.width }}>
                      {seg.label}
                    </div>
                  ))}
                </div>
              )}
              {/*
                Trabajo simultáneo: una barra por día con la cantidad de tareas
                abiertas. El pico es lo que importa, así que se escala al máximo
                del rango visible y no a un valor fijo.
              */}
              <div
                className="relative flex items-end border-t border-border"
                style={{ height: 26, width: timelineW }}
                aria-label="Open tasks per day"
              >
                {days.map((d, i) => (
                  <div
                    key={d.toISOString()}
                    className="flex shrink-0 items-end justify-center"
                    style={{ width: dayW, height: 26 }}
                    title={`${format(d, "dd/MM")}: ${wip[i]} ${wip[i] === 1 ? "open task" : "open tasks"}`}
                  >
                    {wip[i] > 0 && (
                      <div
                        className={cn(
                          "w-full",
                          wip[i] === wipMax ? "bg-primary/70" : "bg-primary/30"
                        )}
                        style={{ height: Math.max(2, (wip[i] / wipMax) * 22) }}
                      />
                    )}
                  </div>
                ))}
                <span className="pointer-events-none absolute left-1 top-0 text-2xs leading-none text-muted-foreground">
                  max {wipMax} in parallel
                </span>
              </div>

              {sprintBands.length > 0 && (
                <div className="relative border-t border-border" style={{ height: 18, width: timelineW }}>
                  {sprintBands.map((b) => (
                    <div
                      key={b.id}
                      className={cn(
                        "absolute top-0 overflow-hidden text-ellipsis whitespace-nowrap border-r border-border/60 px-1 text-center text-2xs leading-[18px]",
                        b.isCurrent
                          ? "bg-primary/10 font-medium text-foreground"
                          : "text-muted-foreground"
                      )}
                      style={{ left: b.left, width: b.width }}
                      title={`${b.name}${b.isCurrent ? " · current" : ""}`}
                    >
                      {/* Con la escala chica no entra el nombre completo. */}
                      {b.width > 70 ? b.name : b.name.replace(/^Sprint /, "S").split(" ·")[0]}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Cuerpo */}
          <div className="relative">
            {/*
              Sprints: bandas verticales alternadas detrás de todo. Van con
              opacidad muy baja a propósito — tienen que dar referencia sin
              competir con las barras ni con la línea de hoy.
            */}
            {sprintBands.map((b, i) => (
              <div
                key={b.id}
                className={cn(
                  "pointer-events-none absolute top-0",
                  i % 2 === 0 ? "bg-muted/40" : "bg-transparent",
                  b.isCurrent && "bg-primary/[0.07]"
                )}
                style={{
                  left: LEFT_W + b.left,
                  width: b.width,
                  height: visibleRows.length * ROW_H,
                }}
                aria-hidden
              />
            ))}
            {sprintBands.map((b) => (
              <div
                key={`${b.id}-line`}
                className="pointer-events-none absolute top-0 w-px bg-border"
                style={{ left: LEFT_W + b.left, height: visibleRows.length * ROW_H }}
                aria-hidden
              />
            ))}

            {/*
              Flechas de precedencia. Se dibujan sobre el timeline con un SVG
              en overlay, del fin de la predecesora al inicio de la sucesora.
              Sólo entre filas visibles: si una punta está colapsada o filtrada,
              la flecha apuntaría a la nada.
            */}
            {(() => {
              if (!showDeps) return null;
              const yOf = new Map(visibleRows.map((r, i) => [r.id, i * ROW_H + ROW_H / 2]));
              const arrows = dependencies
                .map((d) => {
                  const from = eff.get(`t-${d.fromId}`);
                  const to = eff.get(`t-${d.toId}`);
                  const y1 = yOf.get(`t-${d.fromId}`);
                  const y2 = yOf.get(`t-${d.toId}`);
                  if (!from?.e || !to?.s || y1 === undefined || y2 === undefined) return null;
                  const x1 = offset(from.e) + dayW;
                  const x2 = offset(to.s);
                  // Se marca el conflicto: la sucesora arranca antes de que
                  // termine la predecesora.
                  const violated = x2 < x1;
                  return {
                    key: `${d.fromId}-${d.toId}`,
                    fromRow: `t-${d.fromId}`,
                    toRow: `t-${d.toId}`,
                    x1, y1, x2, y2, violated,
                  };
                })
                .filter(Boolean) as Array<{
                key: string; fromRow: string; toRow: string;
                x1: number; y1: number; x2: number; y2: number; violated: boolean;
              }>;
              if (arrows.length === 0) return null;
              return (
                <svg
                  className="pointer-events-none absolute top-0 z-20"
                  style={{ left: LEFT_W, width: timelineW, height: visibleRows.length * ROW_H }}
                  aria-hidden
                >
                  <defs>
                    <marker id="gantt-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                      <path d="M0,0 L6,3 L0,6 Z" className="fill-muted-foreground" />
                    </marker>
                    <marker id="gantt-arrow-bad" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                      <path d="M0,0 L6,3 L0,6 Z" fill="var(--sem-red)" />
                    </marker>
                  </defs>
                  {arrows.map((a) => {
                    /*
                      Dos rutas, y la segunda existe por un caso muy común: que
                      la sucesora arranque justo cuando termina la predecesora.

                      Con la ruta en L simple, el codo cae a la derecha del
                      inicio de la sucesora y el último tramo vuelve hacia la
                      izquierda **por encima de su barra**, con la punta
                      clavada adentro. Se lee como si la flecha atravesara la
                      tarea en vez de llegar a ella.

                      Cuando no hay lugar, la flecha baja al canal entre las dos
                      filas, viaja por ahí —donde no hay nada dibujado— y entra
                      por la izquierda apuntando hacia la derecha, en el sentido
                      del tiempo.
                    */
                    const GAP = 8;
                    const hayLugar = a.x2 - a.x1 >= GAP * 2;
                    const d = hayLugar
                      ? `M ${a.x1} ${a.y1} H ${a.x2 - GAP} V ${a.y2} H ${a.x2}`
                      : `M ${a.x1} ${a.y1} H ${a.x1 + GAP} V ${(a.y1 + a.y2) / 2} H ${a.x2 - GAP} V ${a.y2} H ${a.x2}`;
                    /*
                      Un conflicto se ve siempre: es lo único que la flecha
                      tiene que gritar. Las demás son referencia, y de
                      referencia alcanza con que estén.
                    */
                    const tocaLaFila =
                      hoveredRow !== null &&
                      (a.fromRow === hoveredRow || a.toRow === hoveredRow);
                    const opacity = a.violated
                      ? 1
                      : hoveredRow === null
                        ? 0.3
                        : tocaLaFila
                          ? 1
                          : 0.06;
                    return (
                      <path
                        key={a.key}
                        d={d}
                        fill="none"
                        strokeWidth={tocaLaFila && !a.violated ? 2 : 1.5}
                        stroke={a.violated ? "var(--sem-red)" : "currentColor"}
                        className={cn(
                          "transition-opacity duration-150",
                          a.violated ? "" : "text-muted-foreground"
                        )}
                        opacity={opacity}
                        markerEnd={`url(#${a.violated ? "gantt-arrow-bad" : "gantt-arrow"})`}
                      />
                    );
                  })}
                </svg>
              );
            })()}

            {todayLeft >= 0 && todayLeft <= timelineW && (
              <div className="pointer-events-none absolute top-0 z-10 w-0.5 bg-primary/70" style={{ left: LEFT_W + todayLeft, height: visibleRows.length * ROW_H }} aria-hidden />
            )}

            {visibleRows.map((row) => {
              const isParent = hasChildren(row.id);
              const phaseBar = phaseBarFor(row);
              const isCollapsed = collapsed.has(row.id);
              const span = eff.get(row.id);
              const st = effStatus.get(row.id) ?? "NOT_STARTED";
              const tone = STATUS_TONE[st] ?? "neutral";
              const warn = warningFor(row);
              const barTitle = `${row.label} · ${STATUS_LABEL[st] ?? st}${row.kind !== "milestone" && !isParent ? ` · ${row.progress}%` : ""}${warn ? ` · ${warn.label}` : ""}`;
              const warnIcon = warn ? (
                <span title={warn.label} className="flex shrink-0 items-center" role="img" aria-label={warn.label}>
                  <AlertTriangle className={cn("size-3.5", warn.sev === "high" ? "text-red-500" : "text-amber-500")} />
                </span>
              ) : null;

              const isProject = row.kind === "project";
              return (
                <div
                  key={row.id}
                  onMouseEnter={() => setHoveredRow(row.id)}
                  onMouseLeave={() =>
                    setHoveredRow((cur) => (cur === row.id ? null : cur))
                  }
                  className={cn(
                    "flex border-b border-border last:border-b-0",
                    isProject && "border-t-2 border-t-border first:border-t-0"
                  )}
                >
                  <div
                    className={cn(
                      "sticky left-0 z-30 flex shrink-0 items-center border-r border-border",
                      isProject ? "bg-muted" : "bg-card"
                    )}
                    style={{ width: LEFT_W, height: ROW_H, paddingLeft: 8 + row.depth * 16, paddingRight: 10 }}
                  >
                    {isParent ? (
                      // El chevrón despliega y la etiqueta navega: antes toda la
                      // fila era el botón de desplegar, así que no había forma
                      // de llegar al proyecto o a la tarea desde el Gantt.
                      <span className="flex min-w-0 flex-1 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggle(row.id)}
                          aria-label={isCollapsed ? "Desplegar" : "Contraer"}
                          aria-expanded={!isCollapsed}
                          className="shrink-0 rounded text-muted-foreground hover:text-foreground"
                        >
                          {isCollapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                        </button>
                        <LabelLink href={row.href} taskId={row.taskId}
                          className={cn(
                            "truncate",
                            row.kind === "project" ? "text-sm font-semibold" : row.kind === "phase" ? "text-xs font-semibold uppercase tracking-wide text-muted-foreground" : "text-sm font-medium"
                          )}
                          title={row.label}
                        >
                          {row.label}
                        </LabelLink>
                        <span className="shrink-0 text-2xs font-medium text-muted-foreground">{childCount(row.id)}</span>
                        {row.kind === "person" && (wipByRow.get(row.id)?.max ?? 0) > 0 && (
                          <span
                            className="shrink-0 rounded-full bg-muted px-1.5 text-2xs font-medium tabular-nums text-foreground"
                            title="Most tasks this person has in parallel"
                          >
                            max {wipByRow.get(row.id)!.max}
                          </span>
                        )}
                        {warnIcon}
                      </span>
                    ) : (
                      <span className="flex min-w-0 flex-1 flex-col justify-center pl-[18px]">
                        <span className="flex min-w-0 items-center gap-1.5">
                          {row.kind === "milestone" && <Flag className="size-3 shrink-0 text-fuchsia-600" />}
                          <LabelLink
                            href={row.href}
                            taskId={row.taskId}
                            className="truncate text-sm leading-tight text-foreground"
                            title={row.label}
                          >
                            {row.label}
                          </LabelLink>
                          {warnIcon}
                        </span>
                        {/*
                          El responsable va en un renglón aparte: al lado del
                          título los dos se cortaban a la mitad y no se leía
                          ninguno de los dos.
                        */}
                        {row.ownerName && (
                          <span
                            className="truncate text-2xs leading-tight text-muted-foreground"
                            title={`Owner: ${row.ownerName}`}
                          >
                            {row.ownerName}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  <div
                    className={cn(
                      "relative transition-opacity duration-150",
                      isProject && "bg-muted/60",
                      // Sólo se atenúan las tareas: las fases y el proyecto son
                      // referencia de dónde está uno y tienen que seguir ahí.
                      chainRows && row.kind === "task" && !chainRows.has(row.id)
                        ? "opacity-30"
                        : ""
                    )}
                    style={{ width: timelineW, height: ROW_H, backgroundImage: gridBg }}
                  >
                    {/* Hito */}
                    {row.kind === "milestone" && row.point && (
                      <div
                        className={cn(
                          "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px]",
                          warn?.sev === "high" ? "bg-red-500" : row.status === "COMPLETED" ? "bg-emerald-500" : "bg-fuchsia-600"
                        )}
                        style={{ left: offset(parseYMD(row.point)) + dayW / 2 }}
                        title={barTitle}
                      />
                    )}
                    {/*
                      Fila de persona: en vez de la barra resumen —que para una
                      persona no dice nada— se dibuja su trabajo simultáneo día
                      por día. Es la misma lectura que la banda de arriba, pero
                      de esa persona sola.
                    */}
                    {row.kind === "person" &&
                      (() => {
                        const w = wipByRow.get(row.id);
                        if (!w || w.max === 0) return null;
                        return (
                          <div className="absolute inset-y-0 left-0 flex items-end">
                            {days.map((d, i) => (
                              <div
                                key={d.toISOString()}
                                className="flex shrink-0 items-end justify-center"
                                style={{ width: dayW, height: ROW_H }}
                                title={`${format(d, "dd/MM")}: ${w.perDay[i]} ${
                                  w.perDay[i] === 1 ? "task" : "tasks"
                                } en paralelo`}
                              >
                                {w.perDay[i] > 0 && (
                                  <div
                                    className={cn(
                                      "w-full",
                                      w.perDay[i] === w.max
                                        ? "bar-progress opacity-70"
                                        : "bar-progress opacity-30"
                                    )}
                                    style={{
                                      height: Math.max(
                                        3,
                                        (w.perDay[i] / w.max) * (ROW_H - 12)
                                      ),
                                    }}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })()}

                    {/* Barra resumen (filas con hijos) */}
                    {row.kind !== "milestone" && row.kind !== "person" && isParent && span?.s && span?.e && (
                      <div
                        className={cn(
                          "absolute top-1/2 flex h-[18px] -translate-y-1/2 items-center justify-end overflow-hidden rounded-full pr-1.5",
                          phaseBar?.fill ?? BAR[tone].fill,
                          isCollapsed ? "opacity-95" : "opacity-45"
                        )}
                        style={{ left: offset(span.s), width: Math.max(dayW, (differenceInCalendarDays(span.e, span.s) + 1) * dayW) }}
                        title={barTitle}
                      >
                        {/*
                          Cuántas cosas hay adentro, sobre el propio bloque. Sólo
                          colapsado: es cuando la barra es lo único que se ve y
                          no dice si esconde 2 tareas o 20. Desplegado se cuentan
                          las filas de abajo, y la barra está al 45 % de opacidad
                          —el número quedaría ilegible—.
                          La sombra lo sostiene también sobre las barras claras.
                        */}
                        {isCollapsed && (
                          <span className="text-2xs font-semibold leading-none text-white tabular-nums drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
                            {childCount(row.id)}
                          </span>
                        )}
                      </div>
                    )}
                    {/* Línea base: lo comprometido, para ver la deriva */}
                    {(() => {
                      if (row.kind !== "task" || !row.baselineEnd) return null;
                      const bs = parseYMD(row.baselineStart ?? row.baselineEnd);
                      const be = parseYMD(row.baselineEnd);
                      // Sólo se dibuja si el plan efectivamente se movió;
                      // si no, sería una línea repetida debajo de cada barra.
                      const moved =
                        row.end !== row.baselineEnd || row.start !== row.baselineStart;
                      if (!moved) return null;
                      const drift = row.end
                        ? differenceInCalendarDays(parseYMD(row.end), be)
                        : 0;
                      return (
                        <div
                          className="absolute bottom-1 h-1 rounded-full border border-dashed border-muted-foreground/60"
                          style={{
                            left: offset(bs),
                            width: Math.max(dayW, (differenceInCalendarDays(be, bs) + 1) * dayW),
                          }}
                          title={`Comprometido: ${row.baselineStart ?? "—"} → ${row.baselineEnd}${
                            drift > 0 ? ` · drifted ${drift} days` : ""
                          }`}
                        />
                      );
                    })()}
                    {/* Barra hoja (tareas sin hijos) */}
                    {row.kind !== "milestone" && !isParent && span?.s && span?.e && (
                      <div
                        className={cn("absolute top-1/2 flex h-6 -translate-y-1/2 items-center overflow-hidden rounded", st === "CANCELLED" && "opacity-60")}
                        style={{ left: offset(span.s), width: Math.max(dayW, (differenceInCalendarDays(span.e, span.s) + 1) * dayW) }}
                        title={barTitle}
                      >
                        <div className={cn("h-full w-full", phaseBar?.track ?? BAR[tone].track)}>
                          <div className={cn("h-full", phaseBar?.fill ?? BAR[tone].fill)} style={{ width: `${row.progress}%` }} />
                        </div>
                      </div>
                    )}
                    {/* Cola de atraso: del fin planificado hasta hoy, punteada, para items vencidos y abiertos */}
                    {row.kind !== "milestone" &&
                      span?.s &&
                      span?.e &&
                      !CLOSED.has(st) &&
                      (() => {
                        const barEnd = offset(span.e) + dayW;
                        const tailW = todayLeft - barEnd;
                        if (tailW <= 2) return null;
                        const overdue = differenceInCalendarDays(today, span.e);
                        return (
                          <div
                            className={cn(
                              "pointer-events-none absolute top-1/2 -translate-y-1/2 border-t-2 border-dashed",
                              warn?.sev === "med" ? "border-amber-500" : "border-red-500"
                            )}
                            style={{ left: barEnd, width: tailW }}
                            title={`Atraso: vencido hace ${overdue} d`}
                            aria-hidden
                          />
                        );
                      })()}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
