"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Bot,
  Check,
  CircleDashed,
  Copy,
  Eye,
  Hand,
  Lock,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { TaskPanelHost } from "@/components/tasks/task-panel-host";
import { miniTone, type MapNode, type NodeState, type ProjectMap } from "@/modules/flow/map";
import { layoutDetail, NODE_H, NODE_W } from "@/modules/flow/detail-layout";
import { FLOW_COLOR } from "./colors";

/** Alto de la franja de olas, arriba del lienzo. */
const HEAD = 28;
const MIN_Z = 0.3;
const MAX_Z = 1.6;

const STATE_ICON: Record<NodeState, LucideIcon> = {
  done: Check,
  building: Bot,
  review: Eye,
  blocked: Ban,
  ready: Sparkles,
  waiting: Lock,
  cancelled: CircleDashed,
};
const STATE_LABEL: Record<NodeState, string> = {
  done: "Done",
  building: "In progress",
  review: "Waiting review",
  blocked: "Blocked",
  ready: "Ready to pick up",
  waiting: "Waiting on others",
  cancelled: "Cancelled",
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

const days = (d: number) => (Number.isInteger(d) ? `${d}d` : `${d.toFixed(1)}d`);

/**
 * El proyecto como diagrama de red: cada tarea un nodo con todo su detalle, las
 * precedencias como flechas, las fases como zonas y las olas como columnas. Al
 * costado, lo que conviene hacer ahora.
 */
export function DetailGraph({
  map,
  ownerId,
  className,
}: {
  map: ProjectMap;
  ownerId?: string;
  className?: string;
}) {
  const layout = useMemo(() => layoutDetail(map), [map]);
  const byId = useMemo(() => new Map(map.nodes.map((n) => [n.id, n])), [map.nodes]);
  const [hover, setHover] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);

  // ─── Vista: zoom y desplazamiento ────────────────────────────────────────
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ z: 1, tx: 12, ty: 8 });
  const fitted = useRef(false);
  const contentH = layout.height + HEAD;

  const fit = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    const z = Math.max(MIN_Z, Math.min(1, (el.clientWidth - 24) / layout.width, (el.clientHeight - 16) / contentH));
    setView({ z, tx: Math.max(12, (el.clientWidth - layout.width * z) / 2), ty: 8 });
  }, [layout.width, contentH]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setBox({ w: el.clientWidth, h: el.clientHeight });
      // Al abrir: entero si entra legible; si no, a tamaño real desde el principio.
      if (!fitted.current && el.clientWidth > 0) {
        fitted.current = true;
        const z = Math.min(1, (el.clientWidth - 24) / layout.width, (el.clientHeight - 16) / contentH);
        if (z >= 0.6) fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, layout.width, contentH]);

  // La rueda desplaza; con Ctrl o Cmd —y el pellizco del trackpad, que llega así— acerca.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => {
        if (e.ctrlKey || e.metaKey) {
          const rect = el.getBoundingClientRect();
          const cx = e.clientX - rect.left;
          const cy = e.clientY - rect.top;
          const z = Math.min(MAX_Z, Math.max(MIN_Z, v.z * Math.exp(-e.deltaY * 0.004)));
          return { z, tx: cx - ((cx - v.tx) * z) / v.z, ty: cy - ((cy - v.ty) * z) / v.z };
        }
        return { ...v, tx: v.tx - e.deltaX, ty: v.ty - e.deltaY };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const drag = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    // Arrastrar desde un nodo no mueve el lienzo: el clic tiene que llegar al nodo.
    if ((e.target as HTMLElement).closest("[data-node]")) return;
    drag.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) setView((v) => ({ ...v, tx: d.tx + e.clientX - d.x, ty: d.ty + e.clientY - d.y }));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const zoomBy = (f: number) =>
    setView((v) => {
      const z = Math.min(MAX_Z, Math.max(MIN_Z, v.z * f));
      const cx = box.w / 2;
      const cy = box.h / 2;
      return { z, tx: cx - ((cx - v.tx) * z) / v.z, ty: cy - ((cy - v.ty) * z) / v.z };
    });

  /** Lleva la vista a un nodo y lo hace destellar: es a dónde apunta la cola. */
  const focus = useCallback(
    (id: string) => {
      const p = layout.pos[id];
      if (!p) return;
      setView((v) => {
        const z = Math.max(v.z, 0.8);
        return { z, tx: box.w / 2 - (p.x + NODE_W / 2) * z, ty: box.h / 2 - (p.y + HEAD + NODE_H / 2) * z };
      });
      setFlash(id);
      window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600);
    },
    [layout.pos, box.w, box.h]
  );

  // ─── Resaltado: lo que una tarea necesita y lo que habilita ─────────────
  const related = useMemo(() => {
    if (!hover) return null;
    const out = new Set([hover]);
    const walk = (id: string, down: boolean) => {
      for (const e of map.edges) {
        const [from, to] = down ? [e.fromId, e.toId] : [e.toId, e.fromId];
        if (from === id && !out.has(to)) {
          out.add(to);
          walk(to, down);
        }
      }
    };
    walk(hover, false);
    walk(hover, true);
    return out;
  }, [hover, map.edges]);
  const dimmed = (n: MapNode) =>
    (related !== null && !related.has(n.id)) || (!!ownerId && n.owner?.id !== ownerId);

  const noDeps = map.edges.length === 0;

  return (
    <div className={cn("flex min-h-0 flex-col gap-3 lg:flex-row", className)}>
      <div
        ref={boxRef}
        className="relative min-h-[28rem] flex-1 cursor-grab touch-none overflow-hidden rounded-lg border border-border bg-card active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: layout.width, height: contentH, transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.z})` }}
        >
          <svg className="absolute left-0 top-0" width={layout.width} height={contentH}>
            <defs>
              {(["open", "met", "violated", "critical"] as const).map((k) => (
                <marker key={k} id={`dg-arrow-${k}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M0,0 L8,4 L0,8 z" fill={EDGE[k].color} />
                </marker>
              ))}
            </defs>

            {/* Olas. */}
            {layout.columns.map((c) => (
              <text key={c.wave} x={c.x} y={18} fontSize={11} fill="var(--muted-foreground)">
                {noDeps ? "No dependencies loaded · everything can run in parallel" : c.wave === 0 ? "Wave 1 · no predecessors" : `Wave ${c.wave + 1}`}
              </text>
            ))}

            {/* Zonas por fase. */}
            {layout.bands.map((b, i) => (
              <g key={b.id} transform={`translate(0, ${HEAD})`}>
                <rect
                  x={0}
                  y={b.y}
                  width={layout.width}
                  height={b.h - 4}
                  rx={10}
                  fill={i % 2 ? "color-mix(in srgb, var(--muted) 55%, transparent)" : "color-mix(in srgb, var(--muted) 30%, transparent)"}
                />
                <text x={14} y={b.y + 20} fontSize={12} fontWeight={600} fill="var(--foreground)">
                  {b.name}
                  <tspan fontWeight={400} fill="var(--muted-foreground)">{`  ${b.done}/${b.total}`}</tspan>
                </text>
              </g>
            ))}

            {/* Precedencias. */}
            <g transform={`translate(0, ${HEAD})`}>
              {map.edges.map((e) => {
                const a = layout.pos[e.fromId];
                const b = layout.pos[e.toId];
                if (!a || !b) return null;
                const na = byId.get(e.fromId)!;
                const nb = byId.get(e.toId)!;
                const kind = e.kind === "open" && na.critical && nb.critical ? "critical" : e.kind;
                const x1 = a.x + NODE_W;
                const y1 = a.y + NODE_H / 2;
                const x2 = b.x - 3;
                const y2 = b.y + NODE_H / 2;
                const mx = x1 + Math.max(30, (x2 - x1) / 2);
                const lit = related?.has(e.fromId) && related?.has(e.toId);
                return (
                  <path
                    key={`${e.fromId}>${e.toId}`}
                    d={`M${x1},${y1} C${mx},${y1} ${x2 - Math.max(30, (x2 - x1) / 2)},${y2} ${x2},${y2}`}
                    fill="none"
                    stroke={EDGE[kind].color}
                    strokeWidth={lit ? 2.6 : kind === "critical" ? 2.2 : 1.4}
                    strokeDasharray={EDGE[kind].dash}
                    markerEnd={`url(#dg-arrow-${kind})`}
                    opacity={related === null ? 0.85 : lit ? 1 : 0.08}
                  />
                );
              })}
            </g>
          </svg>

          {map.nodes.map((n) => {
            const p = layout.pos[n.id];
            if (!p) return null;
            return (
              <DetailNode
                key={n.id}
                n={n}
                x={p.x}
                y={p.y + HEAD}
                dim={dimmed(n)}
                flash={flash === n.id}
                onHover={setHover}
                onOpen={setOpenTask}
              />
            );
          })}
        </div>

        <Controls z={view.z} onZoom={zoomBy} onFit={fit} onReset={() => setView({ z: 1, tx: 12, ty: 8 })} />
        <Minimap layout={layout} map={map} view={view} box={box} contentH={contentH} onJump={(x, y) => setView((v) => ({ ...v, tx: box.w / 2 - x * v.z, ty: box.h / 2 - y * v.z }))} />
        <DetailLegend />
      </div>

      <Queue map={map} onFocus={focus} onOpen={setOpenTask} />

      {openTask && <TaskPanelHost taskId={openTask} onClose={() => setOpenTask(null)} />}
    </div>
  );
}

const EDGE = {
  open: { color: "var(--muted-foreground)", dash: undefined },
  met: { color: "var(--flow-done)", dash: "4 4" },
  violated: { color: "var(--flow-blocked)", dash: undefined },
  critical: { color: "var(--tone-critical-fg)", dash: undefined },
} as const;

// ─── Nodo ──────────────────────────────────────────────────────────────────

function DetailNode({
  n,
  x,
  y,
  dim,
  flash,
  onHover,
  onOpen,
}: {
  n: MapNode;
  x: number;
  y: number;
  dim: boolean;
  flash: boolean;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
}) {
  const tone = miniTone(n);
  const Icon = n.state === "building" && !n.agentic ? Hand : STATE_ICON[n.state];
  const live = n.state === "building" && n.agentic && !n.stalled;
  const by = n.state === "building" ? (n.stalled ? "agent stalled" : n.agentic ? "agent" : "by hand") : null;

  return (
    <button
      type="button"
      data-node
      onMouseEnter={() => onHover(n.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onOpen(n.id)}
      title={nodeTitle(n)}
      className={cn(
        "absolute flex flex-col gap-1 overflow-hidden rounded-lg border-2 bg-background px-2.5 py-2 text-left text-xs shadow-sm transition-[opacity,box-shadow] hover:shadow-md",
        n.state === "ready" && "border-dashed",
        n.state === "cancelled" && "line-through opacity-50",
        n.stalled && "border-dashed",
        dim && "opacity-20",
        flash && "ring-4 ring-[var(--tone-progress-bd)]"
      )}
      style={{
        left: x,
        top: y,
        width: NODE_W,
        height: NODE_H,
        borderColor: n.state === "done" ? "color-mix(in srgb, var(--flow-done) 55%, transparent)" : FLOW_COLOR[tone],
        // El camino crítico, como una franja a la izquierda.
        boxShadow: n.critical ? "inset 5px 0 0 var(--tone-critical-fg)" : undefined,
      }}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-white", live && "animate-pulse")}
          style={{ background: FLOW_COLOR[tone] }}
        >
          <Icon className="size-3" aria-hidden />
        </span>
        <span className="truncate font-semibold text-muted-foreground">{n.code ?? "—"}</span>
        {by && (
          <span
            className={cn(
              "shrink-0 rounded px-1 text-[10px]",
              n.stalled ? "tone-danger" : n.agentic ? "tone-progress" : "tone-neutral"
            )}
          >
            {by}
          </span>
        )}
        {n.owner && (
          <span className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold" title={n.owner.name}>
            {initials(n.owner.name)}
          </span>
        )}
      </div>
      <p className="line-clamp-2 font-medium leading-snug text-foreground">{n.title}</p>
      <div className="mt-auto flex items-center gap-2 text-[10px] text-muted-foreground">
        {n.dueOn !== null ? (
          <span className={cn(n.overdue && "font-semibold text-[var(--tone-warning-fg)]")}>
            {n.overdue ? "Late · " : ""}
            {formatDate(n.dueOn, "dd/MM")}
          </span>
        ) : (
          <span>no due date</span>
        )}
        {n.critical ? (
          <span className="font-semibold text-[var(--tone-critical-fg)]">critical</span>
        ) : n.slackDays !== null && n.slackDays > 0 ? (
          <span title="Can slip this much without moving the project's end">+{days(n.slackDays)} slack</span>
        ) : null}
        {n.rework > 0 && <span title="Bounced back from review">↺{n.rework}</span>}
        {n.state === "waiting" ? (
          <span className="ml-auto">waits on {n.pendingDeps}</span>
        ) : n.unlocks > 0 ? (
          <span className="ml-auto">unlocks {n.unlocks}</span>
        ) : null}
      </div>
    </button>
  );
}

function nodeTitle(n: MapNode) {
  return [
    `${n.code ? `${n.code} · ` : ""}${n.title}`,
    n.parentTitle ? `in ${n.parentTitle}` : null,
    STATE_LABEL[n.state] + (n.state === "building" ? (n.stalled ? " · agent stalled, no trail in 48h" : n.agentic ? " · agent" : " · by hand") : ""),
    n.owner ? `operated by ${n.owner.name}` : "no owner",
    n.dueOn !== null ? `${n.overdue ? "late, was due" : "due"} ${formatDate(n.dueOn)}` : "no due date",
    n.slackDays !== null
      ? `${days(n.durationDays)} of work${n.assumedDuration ? " (assumed: no estimate)" : ""} · ${n.critical ? "on the critical path" : `${days(n.slackDays)} slack`}`
      : null,
    n.pendingDeps > 0 ? `waits on ${n.pendingDeps} open predecessors` : null,
    n.unlocks > 0 ? `closing it unlocks ${n.unlocks}` : null,
    n.rework > 0 ? `bounced from review ${n.rework}×` : null,
    n.lastNote ? `last agent note (${formatDate(n.lastNote.at, "dd/MM HH:mm")}): ${n.lastNote.text}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Qué hacer ahora ───────────────────────────────────────────────────────

/**
 * Tres listas, en el orden en que conviene atenderlas: lo colgado —trabajo que
 * parece activo y no lo está—, lo que espera revisión y lo listo que nadie
 * tomó. Dentro de cada una, primero lo que más destraba.
 */
function Queue({
  map,
  onFocus,
  onOpen,
}: {
  map: ProjectMap;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const rank = (a: MapNode, b: MapNode) =>
    Number(b.critical) - Number(a.critical) || b.unlocks - a.unlocks || (a.slackDays ?? 0) - (b.slackDays ?? 0);
  const stalled = map.nodes.filter((n) => n.stalled).sort(rank);
  const review = map.nodes.filter((n) => n.state === "review").sort(rank);
  const ready = map.nodes.filter((n) => n.state === "ready").sort(rank);

  return (
    <aside className="flex w-full shrink-0 flex-col gap-3 overflow-y-auto lg:max-h-full lg:w-80">
      <p className="text-sm font-semibold">What to do now</p>
      <QueueSection
        icon={TriangleAlert}
        title="Stalled sessions"
        hint="Look like work in progress, but the agent stopped"
        items={stalled}
        empty="No stalled session"
        action="resume"
        onFocus={onFocus}
        onOpen={onOpen}
      />
      <QueueSection
        icon={Eye}
        title="Review first"
        hint="Waiting on a person, what unlocks most on top"
        items={review}
        empty="Nothing waiting review"
        onFocus={onFocus}
        onOpen={onOpen}
      />
      <QueueSection
        icon={Sparkles}
        title="Ready to pick up"
        hint="Predecessors closed and nobody on them"
        items={ready}
        empty="Nothing ready"
        action="start"
        onFocus={onFocus}
        onOpen={onOpen}
      />
    </aside>
  );
}

const PAGE = 8;

function QueueSection({
  icon: Icon,
  title,
  hint,
  items,
  empty,
  action,
  onFocus,
  onOpen,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  items: MapNode[];
  empty: string;
  action?: "start" | "resume";
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, PAGE);
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <Icon className="size-3.5" aria-hidden />
        {title}
        <span className="ml-auto tabular-nums text-muted-foreground">{items.length}</span>
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1">
          {shown.map((n) => (
            <li key={n.id} className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted">
              <button type="button" className="min-w-0 flex-1 text-left text-xs" onClick={() => onFocus(n.id)} onDoubleClick={() => onOpen(n.id)} title="Show in the graph · double click to open">
                <span className="font-semibold text-muted-foreground">{n.code ?? "—"}</span>{" "}
                <span className="line-clamp-1">{n.title}</span>
                <span className="text-[10px] text-muted-foreground">
                  {n.critical ? "critical · " : ""}
                  {n.unlocks > 0 ? `unlocks ${n.unlocks}` : "unlocks nothing"}
                  {n.owner ? ` · ${n.owner.name}` : ""}
                </span>
              </button>
              {action && n.code && <CopyCommand code={n.code} action={action} />}
            </li>
          ))}
        </ul>
      )}
      {items.length > PAGE && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 text-[11px] text-muted-foreground hover:underline">
          {all ? "Show less" : `Show ${items.length - PAGE} more`}
        </button>
      )}
    </section>
  );
}

/**
 * Copia el comando con el que se arranca la sesión: Roadmap IT no lanza agentes, pero
 * puede dejar el siguiente paso a un pegado de distancia. Para retomar se
 * arranca igual: `/ticket` detecta el handoff previo.
 */
function CopyCommand({ code, action }: { code: string; action: "start" | "resume" }) {
  const [done, setDone] = useState(false);
  const cmd = `/platform-flow:ticket ${code}`;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(cmd);
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        } catch {
          // Sin permiso de portapapeles: el comando queda en el título para copiarlo a mano.
        }
      }}
      className="flex shrink-0 items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-background hover:text-foreground"
      title={`Copy "${cmd}" to ${action === "start" ? "start" : "resume"} an agent session`}
    >
      {done ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
      {done ? "copied" : action}
    </button>
  );
}

// ─── Controles, minimapa y leyenda ─────────────────────────────────────────

function Controls({ z, onZoom, onFit, onReset }: { z: number; onZoom: (f: number) => void; onFit: () => void; onReset: () => void }) {
  const btn = "flex size-7 items-center justify-center rounded-md hover:bg-muted";
  return (
    <div className="absolute right-3 top-3 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 text-xs shadow-sm" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className={btn} onClick={() => onZoom(1 / 1.2)} aria-label="Zoom out">
        <Minus className="size-3.5" />
      </button>
      <button type="button" className="w-12 rounded-md py-1 tabular-nums hover:bg-muted" onClick={onReset} title="Actual size">
        {Math.round(z * 100)}%
      </button>
      <button type="button" className={btn} onClick={() => onZoom(1.2)} aria-label="Zoom in">
        <Plus className="size-3.5" />
      </button>
      <button type="button" className={btn} onClick={onFit} aria-label="Fit to screen" title="Fit">
        <Maximize2 className="size-3.5" />
      </button>
    </div>
  );
}

/** El grafo entero en chico, con el recuadro de lo que se está viendo. Un clic lleva ahí. */
function Minimap({
  layout,
  map,
  view,
  box,
  contentH,
  onJump,
}: {
  layout: ReturnType<typeof layoutDetail>;
  map: ProjectMap;
  view: { z: number; tx: number; ty: number };
  box: { w: number; h: number };
  contentH: number;
  onJump: (x: number, y: number) => void;
}) {
  const W = 180;
  const s = W / Math.max(layout.width, contentH * 1.6);
  const H = Math.max(40, contentH * s);
  // Si todo entra en pantalla, el minimapa no aporta.
  if (layout.width * view.z <= box.w && contentH * view.z <= box.h) return null;
  return (
    <svg
      width={W}
      height={H}
      className="absolute bottom-3 right-3 z-10 cursor-pointer rounded-md border border-border bg-card/95 shadow-sm"
      onPointerDown={(e) => {
        e.stopPropagation();
        const r = (e.currentTarget as SVGElement).getBoundingClientRect();
        onJump((e.clientX - r.left) / s, (e.clientY - r.top) / s);
      }}
    >
      {layout.bands.map((b, i) => (
        <rect key={b.id} x={0} y={(b.y + HEAD) * s} width={layout.width * s} height={b.h * s} fill={i % 2 ? "var(--muted)" : "transparent"} />
      ))}
      {map.nodes.map((n) => {
        const p = layout.pos[n.id];
        return p ? (
          <rect key={n.id} x={p.x * s} y={(p.y + HEAD) * s} width={Math.max(2, NODE_W * s)} height={Math.max(2, NODE_H * s)} fill={FLOW_COLOR[miniTone(n)]} rx={1} />
        ) : null;
      })}
      <rect
        x={(-view.tx / view.z) * s}
        y={(-view.ty / view.z) * s}
        width={(box.w / view.z) * s}
        height={(box.h / view.z) * s}
        fill="none"
        stroke="var(--foreground)"
        strokeWidth={1.2}
      />
    </svg>
  );
}

function DetailLegend() {
  const dot = (c: string) => <span className="size-2.5 rounded-full" style={{ background: c }} />;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex max-w-[60%] flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-card/95 px-2 py-1 text-[11px] text-muted-foreground shadow-sm">
      <span className="inline-flex items-center gap-1">{dot("var(--flow-done)")} done</span>
      <span className="inline-flex items-center gap-1">{dot("var(--flow-working)")} in progress</span>
      <span className="inline-flex items-center gap-1">{dot("var(--flow-late)")} late</span>
      <span className="inline-flex items-center gap-1">{dot("var(--flow-blocked)")} blocked</span>
      <span className="inline-flex items-center gap-1">{dot("var(--flow-pending)")} not started</span>
      <span className="inline-flex items-center gap-1">
        <span className="h-2.5 w-1 rounded-sm bg-[var(--tone-critical-fg)]" /> critical path
      </span>
      <span>dashed border: ready to pick up · drag to move · Ctrl/⌘ + scroll to zoom</span>
    </div>
  );
}
