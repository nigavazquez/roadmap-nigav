"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Bot,
  Check,
  CircleDashed,
  Eye,
  Lock,
  Network,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/dates";
import { DetailGraph } from "./detail-graph";
import { FLOW_COLOR, FLOW_LABEL, FLOW_ORDER } from "./colors";
import {
  MINI_H,
  MINI_W,
  miniTone,
  type MiniInfo,
  type MiniPhase,
  type MiniGraph,
  type MiniTone,
  type NodeState,
  type ProjectMap,
} from "@/modules/flow/map";

export type ProjectMapEntry = {
  id: string;
  name: string;
  status: string;
  map: ProjectMap;
  /**
   * La miniatura ya dispuesta. Se calcula en el servidor y viaja hecha: la
   * simulación de fuerzas amplifica diferencias de redondeo, y recalcularla en
   * el navegador daba posiciones distintas a las del HTML y rompía la hidratación.
   */
  mini?: MiniGraph;
};

/**
 * Cómo se ve cada estado. La frontera —listo y sin tomar— lleva el borde
 * punteado de acento: es lo que un agente podría estar haciendo ya.
 */
const STATE: Record<NodeState, { label: string; icon: LucideIcon; tone: string; bar: string }> = {
  done: { label: "Done", icon: Check, tone: "tone-success", bar: "var(--tone-success-fg)" },
  building: { label: "Agent building", icon: Bot, tone: "tone-progress", bar: "var(--tone-progress-bg)" },
  review: { label: "Waiting review", icon: Eye, tone: "tone-warning", bar: "var(--tone-warning-fg)" },
  blocked: { label: "Blocked", icon: Ban, tone: "tone-danger", bar: "var(--tone-danger-fg)" },
  ready: { label: "Ready to pick up", icon: Sparkles, tone: "tone-info", bar: "var(--tone-info-bd)" },
  waiting: { label: "Waiting on others", icon: Lock, tone: "tone-neutral", bar: "var(--tone-neutral-bd)" },
  cancelled: { label: "Cancelled", icon: CircleDashed, tone: "tone-cancelled", bar: "transparent" },
};
const ORDER: NodeState[] = ["done", "review", "building", "blocked", "ready", "waiting"];


/** Barra de avance partida por estado: cuánto está hecho, en manos de quién y qué falta. */
function StateBar({ map, className }: { map: ProjectMap; className?: string }) {
  const s = map.summary;
  const total = Math.max(1, s.total - s.cancelled);
  return (
    <div className={cn("flex h-2 overflow-hidden rounded-full bg-muted", className)}>
      {ORDER.map((k) =>
        s[k] > 0 ? (
          <div key={k} title={`${STATE[k].label}: ${s[k]}`} style={{ width: `${(s[k] / total) * 100}%`, background: STATE[k].bar }} />
        ) : null
      )}
    </div>
  );
}

// ─── Portafolio ────────────────────────────────────────────────────────────

/**
 * Todos los proyectos abiertos, cada uno con su avance partido por estado y lo
 * que importa de sus agentes. El grafo con los nombres va en el detalle: acá
 * se busca de un vistazo cuáles avanzan, cuáles tienen agentes encima y cuáles
 * tienen trabajo listo que nadie tomó.
 */
export function PortfolioMap({
  entries,
  hrefs,
}: {
  entries: ProjectMapEntry[];
  /** Enlace al mapa de cada proyecto, armado en el servidor con los filtros vigentes. */
  hrefs: Record<string, string>;
}) {
  const visible = entries.filter((e) => e.map.summary.total > 0);
  if (visible.length === 0) {
    return <EmptyState icon={Network} title="No open project with tasks" description="Pick another roadmap, or open a project that has tasks." />;
  }
  // Primero lo que tiene agentes o trabajo trabado: es donde está pasando algo.
  const weight = (e: ProjectMapEntry) =>
    e.map.summary.agentsBuilding * 2 + e.map.summary.blocked + e.map.summary.overdue;
  const sorted = [...visible].sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name));

  return (
    <div className="flex flex-col gap-3">
      <MiniLegend />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((e) => (
          <ProjectCard key={e.id} entry={e} href={hrefs[e.id]} />
        ))}
      </div>
    </div>
  );
}

const MINI_COLOR = FLOW_COLOR;
const MINI_LABEL = FLOW_LABEL;
const MINI_ORDER = FLOW_ORDER;
/** Margen de la miniatura: el mismo con el que el motor la dispuso. */
const MINI_PAD_PX = 10;

function ProjectCard({ entry, href }: { entry: ProjectMapEntry; href: string }) {
  const s = entry.map.summary;
  const graph = entry.mini ?? { nodes: [], links: [], r: 0 };
  const counts = useMemo(() => {
    const c: Record<MiniTone, number> = { done: 0, working: 0, late: 0, blocked: 0, pending: 0 };
    for (const n of entry.map.nodes) if (n.state !== "cancelled") c[miniTone(n)] += 1;
    return c;
  }, [entry.map]);
  const total = Math.max(1, s.total - s.cancelled);

  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-lg border border-border bg-card p-4 transition-colors hover:border-[var(--tone-progress-bd)]"
    >
      <p className="line-clamp-1 font-medium group-hover:underline" title={entry.name}>
        {entry.name}
      </p>
      <div className="flex gap-4">
        {/* Avance vertical, partido por estado, con los agentes debajo. */}
        <div className="flex w-12 shrink-0 flex-col items-center gap-2">
          <span className="text-lg font-semibold tabular-nums">{s.progress}%</span>
          <div className="flex h-32 w-3 flex-col-reverse overflow-hidden rounded-full bg-muted" aria-label={`${s.progress}% done`}>
            {/* Avance, no composición: lo hecho y, encima, lo que está en curso.
                Lo atrasado y lo trabado ya lo dice el grafo; sumarlo acá hacía
                que un proyecto al 0% se viera lleno. */}
            {(["done", "working"] as const).map((k) =>
              counts[k] > 0 ? (
                <div key={k} title={`${MINI_LABEL[k]}: ${counts[k]}`} style={{ height: `${(counts[k] / total) * 100}%`, background: MINI_COLOR[k] }} />
              ) : null
            )}
          </div>
          <span
            className={cn("flex items-center gap-1 text-xs tabular-nums", s.agentsBuilding > 0 ? "text-foreground" : "text-muted-foreground")}
            title={`${s.agentsBuilding} agents building${s.stalled > 0 ? ` · ${s.stalled} stalled` : ""}`}
          >
            <Bot className="size-3.5" aria-hidden />
            {s.agentsBuilding}
          </span>
        </div>
        <MiniGraphSvg graph={graph} />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>
          {s.done}/{total} done
        </span>
        {counts.working > 0 && <span>{counts.working} in progress</span>}
        {counts.late > 0 && <span className="font-medium text-[var(--tone-warning-fg)]">{counts.late} late</span>}
        {counts.blocked > 0 && <span className="font-medium text-[var(--tone-danger-fg)]">{counts.blocked} blocked</span>}
      </div>
    </Link>
  );
}

/** El grafo en miniatura: sin nombres, sólo forma y color; el resumen aparece al pasar el cursor. */
function MiniGraphSvg({ graph }: { graph: MiniGraph }) {
  const { r } = graph;
  const [hover, setHover] = useState<number | null>(null);
  const px = (x: number) => MINI_PAD_PX + x * (MINI_W - 2 * MINI_PAD_PX);
  const py = (y: number) => MINI_PAD_PX + y * (MINI_H - 2 * MINI_PAD_PX);
  const hovered = hover !== null ? graph.nodes[hover] : null;

  return (
    <div className="relative min-w-0 flex-1" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${MINI_W} ${MINI_H}`} className="h-40 w-full" role="img" aria-label="Tasks of the project as a graph">
        {graph.links.map((l, i) => {
          const lit = hover !== null && (l.a === hover || l.b === hover);
          return (
            <line
              key={i}
              x1={px(graph.nodes[l.a].x)}
              y1={py(graph.nodes[l.a].y)}
              x2={px(graph.nodes[l.b].x)}
              y2={py(graph.nodes[l.b].y)}
              stroke="var(--muted-foreground)"
              strokeOpacity={lit ? 0.9 : l.kind === "dep" ? 0.75 : 0.3}
              strokeWidth={lit ? 1.6 : l.kind === "dep" ? 1.3 : 0.8}
            />
          );
        })}
        {graph.nodes.map((n, i) =>
          n.tone === "root" ? (
            <circle key={n.id} cx={px(n.x)} cy={py(n.y)} r={Math.max(3, r * 0.6)} fill="var(--muted-foreground)" opacity={0.7} />
          ) : n.tone === "hub" ? (
            <g key={n.id} onMouseEnter={() => setHover(i)}>
              <circle cx={px(n.x)} cy={py(n.y)} r={Math.max(6, r)} fill="transparent" />
              <circle
                cx={px(n.x)}
                cy={py(n.y)}
                r={hover === i ? Math.max(3, r * 0.7) : Math.max(2, r * 0.45)}
                fill="var(--muted-foreground)"
                opacity={hover === i ? 0.9 : 0.5}
              />
            </g>
          ) : (
            <g key={n.id} onMouseEnter={() => setHover(i)}>
              {/* Área de toque más grande que el punto: con sesenta tareas, el punto mide tres píxeles. */}
              <circle cx={px(n.x)} cy={py(n.y)} r={Math.max(r + 2, 6)} fill="transparent" />
              <circle
                cx={px(n.x)}
                cy={py(n.y)}
                r={hover === i ? r + 1.5 : r}
                fill={MINI_COLOR[n.tone]}
                stroke={hover === i ? "var(--foreground)" : "var(--card)"}
                strokeWidth={hover === i ? 1.5 : 1}
              />
            </g>
          )
        )}
      </svg>
      {hovered?.phase && (
        <PhaseTooltip
          phase={hovered.phase}
          left={(px(hovered.x) / MINI_W) * 100}
          top={(py(hovered.y) / MINI_H) * 100}
        />
      )}
      {hovered?.info && (
        <MiniTooltip
          info={hovered.info}
          tone={hovered.tone as MiniTone}
          // En porcentajes de la caja: la miniatura se estira con la tarjeta.
          left={(px(hovered.x) / MINI_W) * 100}
          top={(py(hovered.y) / MINI_H) * 100}
        />
      )}
    </div>
  );
}

const NODE_STATE_LABEL: Record<NodeState, string> = {
  done: "Done",
  building: "In progress",
  review: "Waiting review",
  blocked: "Blocked",
  ready: "Not started · ready to pick up",
  waiting: "Not started · waiting on others",
  cancelled: "Cancelled",
};

function MiniTooltip({ info, tone, left, top }: { info: MiniInfo; tone: MiniTone; left: number; top: number }) {
  // Del lado con más lugar: un punto pegado al borde derecho abre hacia la izquierda.
  const alignRight = left > 55;
  const below = top < 45;
  const state =
    info.state === "building"
      ? info.stalled
        ? "In progress · agent stalled"
        : info.agentic
          ? "In progress · agent"
          : "In progress · by hand"
      : NODE_STATE_LABEL[info.state];
  return (
    <div
      className="pointer-events-none absolute z-20 w-60 rounded-md border border-border bg-card p-2.5 text-xs text-foreground shadow-md"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        transform: `translate(${alignRight ? "calc(-100% - 10px)" : "10px"}, ${below ? "8px" : "calc(-100% - 8px)"})`,
      }}
      role="tooltip"
    >
      <p className="font-medium leading-snug">
        {info.code && <span className="mr-1 text-muted-foreground">{info.code}</span>}
        {info.title}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5">
        <span className="size-2 shrink-0 rounded-full" style={{ background: MINI_COLOR[tone] }} />
        {state}
      </p>
      <p className={cn("mt-0.5", info.overdue ? "font-medium text-[var(--tone-warning-fg)]" : "text-muted-foreground")}>
        {info.dueOn === null
          ? "No expected end date"
          : `${info.state === "done" ? "Was due" : info.overdue ? "Late · was due" : "Due"} ${formatDate(info.dueOn)}`}
      </p>
      {info.owner && <p className="mt-0.5 text-muted-foreground">{info.owner}</p>}
    </div>
  );
}

/** Resumen de una fase: su nombre, cuánto está hecho y qué pide atención. */
function PhaseTooltip({ phase, left, top }: { phase: MiniPhase; left: number; top: number }) {
  const alignRight = left > 55;
  const below = top < 45;
  const open = phase.total - phase.done;
  return (
    <div
      className="pointer-events-none absolute z-20 w-56 rounded-md border border-border bg-card p-2.5 text-xs text-foreground shadow-md"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        transform: `translate(${alignRight ? "calc(-100% - 10px)" : "10px"}, ${below ? "8px" : "calc(-100% - 8px)"})`,
      }}
      role="tooltip"
    >
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Phase</p>
      <p className="font-medium leading-snug">{phase.name}</p>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-muted">
        {(["done", "working", "late", "blocked"] as const).map((k) =>
          phase[k] > 0 ? <div key={k} style={{ width: `${(phase[k] / Math.max(1, phase.total)) * 100}%`, background: MINI_COLOR[k] }} /> : null
        )}
      </div>
      <p className="mt-1.5">
        {phase.done}/{phase.total} done
        {open > 0 && <span className="text-muted-foreground">{` · ${open} open`}</span>}
      </p>
      <p className="mt-0.5 flex flex-wrap gap-x-2 text-muted-foreground">
        {phase.working > 0 && <span>{phase.working} in progress</span>}
        {phase.late > 0 && <span className="font-medium text-[var(--tone-warning-fg)]">{phase.late} late</span>}
        {phase.blocked > 0 && <span className="font-medium text-[var(--tone-danger-fg)]">{phase.blocked} blocked</span>}
        {phase.pending > 0 && <span>{phase.pending} not started</span>}
      </p>
    </div>
  );
}

function MiniLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {MINI_ORDER.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: MINI_COLOR[k] }} />
          {MINI_LABEL[k]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-muted-foreground opacity-50" /> project / phase
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Bot className="size-3.5" aria-hidden /> agents building
      </span>
      <span>Thin lines: project → phase → task. Darker ones: dependencies</span>
    </div>
  );
}

// ─── Un proyecto ───────────────────────────────────────────────────────────

export function ProjectMapView({
  entry,
  ownerId,
  embedded = false,
}: {
  entry: ProjectMapEntry;
  ownerId?: string;
  /**
   * Dentro de la página del proyecto: sin el nombre —la página ya lo dice— y
   * con un alto acotado, para que el grafo no empuje las fases fuera de vista.
   */
  embedded?: boolean;
}) {
  const { map } = entry;
  const s = map.summary;

  if (map.nodes.length === 0) {
    return <EmptyState icon={Network} title="This project has no tasks yet" />;
  }
  const noDeps = map.edges.length === 0;
  const byHand = s.building - s.agentsBuilding - s.stalled;

  return (
    <div className={cn("flex min-h-0 flex-col gap-3", !embedded && "flex-1")}>
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-medium">{embedded ? "Where the work is" : entry.name}</p>
          <p className="text-sm text-muted-foreground">
            <span className="text-2xl font-semibold tabular-nums text-foreground">{s.progress}%</span> done ·{" "}
            {s.done}/{s.total - s.cancelled} tasks
          </p>
        </div>
        <StateBar map={map} className="mt-3 h-3" />
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <Stat
            icon={Bot}
            label="Agents building"
            value={s.agentsBuilding}
            hint={[s.stalled > 0 ? `${s.stalled} stalled` : null, byHand > 0 ? `${byHand} by hand` : null].filter(Boolean).join(" · ") || "all live"}
            alert={s.stalled > 0}
          />
          <Stat icon={Eye} label="Waiting review" value={s.review} hint="on a person" alert={s.review > s.agentsBuilding && s.review > 0} />
          <Stat icon={Sparkles} label="Ready to pick up" value={s.ready} hint="nobody on them" />
          <Stat icon={Lock} label="Waiting on others" value={s.waiting} hint="predecessors open" />
          <Stat icon={Ban} label="Blocked" value={s.blocked} hint={s.overdue > 0 ? `${s.overdue} late` : ""} alert={s.blocked > 0} />
          <Stat
            icon={Network}
            label="Critical path"
            value={noDeps ? "—" : `${s.criticalDays}d`}
            alert={!!s.dominant}
            hint={
              noDeps
                ? "no dependencies loaded"
                : s.dominant
                  ? `${s.dominant.code ?? "one task"} alone is ${s.dominant.days}d · check its estimate`
                  : s.assumedDurations > 0
                  ? `of work left · ${s.assumedDurations} tasks without estimate count 1d`
                  : "of work left, even with unlimited agents"
            }
          />
        </div>
      </div>

      <DetailGraph map={map} ownerId={ownerId} className={embedded ? "h-[75vh]" : "min-h-[36rem] flex-1"} />
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  alert,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  hint: string;
  alert?: boolean;
}) {
  return (
    <div className="rounded-md border border-border px-3 py-2">
      <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {label}
      </p>
      <p className={cn("text-xl font-semibold tabular-nums", alert && "text-[var(--tone-warning-fg)]")}>{value}</p>
      {hint && <p className="truncate text-[11px] text-muted-foreground" title={hint}>{hint}</p>}
    </div>
  );
}
