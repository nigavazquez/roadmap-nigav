"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlarmClock, CircleCheck, GitBranch, GitFork, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_LABELS } from "@/config/enums";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import type { FlowBranch, FlowLayout } from "@/modules/flow/layout";

const ROW_H = 56;
const LANE_W = 26;
/** El tronco es el roadmap: de ahí salen las ramas y ahí vuelven. */
const TRUNK_X = 18;
const PALETTE = 8;
const METRICS_W = 176;
const NAMES_MIN_W = 288;

const STATUS_LABEL: Record<string, string> = PROJECT_STATUS_LABELS;

const color = (b: FlowBranch) => `var(--phase-${b.color % PALETTE})`;
const laneX = (lane: number) => TRUNK_X + (lane + 1) * LANE_W;

/**
 * Alto de cada fila. Casi todas miden lo mismo, pero la de hoy lista todo lo
 * que está corriendo y un tramo puede abrir cinco ramas de golpe: esas crecen
 * lo que haga falta en vez de cortar nombres.
 */
type Geo = { y: (i: number) => number; top: (i: number) => number; h: (i: number) => number; height: number };
const CHIPS_PER_LINE = 3;
function rowGeometry(chipCounts: number[]): Geo {
  const hs = chipCounts.map((c) => Math.max(ROW_H, 14 + Math.ceil(c / CHIPS_PER_LINE) * 24));
  const tops: number[] = [];
  let acc = 0;
  for (const h of hs) {
    tops.push(acc);
    acc += h;
  }
  return { y: (i) => tops[i] + hs[i] / 2, top: (i) => tops[i], h: (i) => hs[i], height: acc };
}

type Verb = "opens" | "merges" | "running" | "continues";
type Chip = { b: FlowBranch; verb: Verb };

/** Una curva vertical suave entre dos puntos, como las de `git log --graph`. */
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const my = (y1 + y2) / 2;
  return `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`;
};

type Segment = { y1: number; y2: number; kind: "done" | "plan" | "late" };

/**
 * Los tramos del cuerpo de una rama. Lo hecho va lleno; lo que falta según el
 * plan, punteado; y lo que ya debió terminar y sigue abierto, en rojo.
 */
function segments(b: FlowBranch, today: number, g: Geo): Segment[] {
  const rowY = g.y;
  const top = b.clippedStart ? 0 : rowY(b.from);
  const bottom = b.clippedEnd ? g.top(b.to) + g.h(b.to) : rowY(b.to);
  if (b.closed) return [{ y1: top, y2: bottom, kind: "done" }];
  if (b.from > today) return [{ y1: top, y2: bottom, kind: "plan" }];

  const out: Segment[] = [];
  const planEnd = b.planEnd ?? today;
  const solidEnd = Math.min(today, planEnd);
  out.push({ y1: top, y2: rowY(solidEnd), kind: "done" });
  if (planEnd > today) out.push({ y1: rowY(today), y2: bottom, kind: "plan" });
  if (b.overdue) out.push({ y1: rowY(planEnd), y2: rowY(today), kind: "late" });
  return out;
}

export function FlowGraph({ layout }: { layout: FlowLayout }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);

  const { buckets, branches, links, rows, todayIndex } = layout;
  const n = buckets.length;
  const today = Math.min(Math.max(todayIndex, 0), n - 1);
  const graphW = laneX(Math.max(layout.lanes, 1) - 1) + LANE_W;
  const maxOpen = Math.max(1, ...rows.map((r) => r.open));

  /** Lo que se ilumina al pasar por una rama: ella y sus vecinas por dependencia. */
  const related = useMemo(() => {
    if (!hover) return null;
    const s = new Set([hover]);
    for (const l of links) {
      if (l.fromId === hover) s.add(l.toId);
      if (l.toId === hover) s.add(l.fromId);
    }
    return s;
  }, [hover, links]);
  const dim = (id: string) => related !== null && !related.has(id);

  /**
   * Qué se nombra en cada fila: lo que se abre, lo que se une, y en la de hoy lo
   * que está corriendo —parado en hoy, sin esto los nombres quedan filas más
   * arriba—. En la primera, lo que ya venía abierto de antes de la ventana.
   */
  const chips = useMemo(() => {
    const out: Chip[][] = buckets.map(() => []);
    if (n === 0) return out;
    for (const b of branches) if (b.clippedStart) out[0].push({ b, verb: "continues" });
    for (const b of branches) if (!b.clippedStart) out[b.from].push({ b, verb: "opens" });
    for (const b of branches) {
      if (!b.closed && b.from < today && b.to >= today) out[today].push({ b, verb: "running" });
    }
    for (const b of branches) if (b.closed && !b.clippedEnd) out[b.to].push({ b, verb: "merges" });
    return out;
  }, [branches, buckets, n, today]);
  const geo = useMemo(() => rowGeometry(chips.map((c) => c.length)), [chips]);
  const rowY = geo.y;
  const height = geo.height;

  // Arranca mirando hoy, con un poco de historia arriba.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = Math.max(0, rowY(today) - el.clientHeight / 3);
  }, [today, rowY]);

  if (branches.length === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title="Nothing to draw in this window"
        description="No project with dates falls inside it. Try a longer window or another roadmap."
      />
    );
  }

  const now = rows[today];
  const overdue = branches.filter((b) => b.overdue).length;
  const conflicts = links.filter((l) => l.conflict).length;
  const hovered = hover ? branches.find((b) => b.id === hover) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="In parallel now"
          value={now.open}
          icon={GitBranch}
          tone="progress"
          hint={`${buckets[today].label}`}
        />
        <StatCard
          label="Peak"
          value={layout.peak?.open ?? 0}
          icon={GitFork}
          hint={layout.peak ? `in ${buckets[layout.peak.bucket].label}` : undefined}
        />
        <StatCard
          label="Branches per person"
          value={now.branchesPerPerson ?? "—"}
          icon={Users}
          // Más de uno y medio es alternar, no paralelizar.
          tone={(now.branchesPerPerson ?? 0) > 1.5 ? "warning" : "neutral"}
          hint={
            now.busiest && now.busiest.branches > 1
              ? `${now.busiest.name} is on ${now.busiest.branches}`
              : `${now.people} people active`
          }
        />
        <StatCard
          label="Closed per sprint"
          value={layout.throughput ?? "—"}
          icon={CircleCheck}
          tone="success"
          hint="leaf tasks, last 3 sprints"
        />
        <StatCard
          label="Overdue branches"
          value={overdue}
          icon={AlarmClock}
          tone={overdue > 0 ? "danger" : "neutral"}
          hint={conflicts > 0 ? `${conflicts} dependency conflicts` : "still open past their end"}
        />
      </div>

      <Legend />

      <div
        ref={scrollRef}
        // Alto mínimo: en un teléfono las tarjetas de arriba se comían todo y el
        // grafo quedaba en cero.
        className="relative min-h-[28rem] flex-1 overflow-auto rounded-lg border border-border bg-card"
      >
        {/*
          Ancho mínimo explícito y no `min-w-max`: con `max` la columna de nombres
          crece hasta que entran todos en una línea y nunca parte renglón.
        */}
        <div className="relative flex" style={{ height, minWidth: METRICS_W + graphW + NAMES_MIN_W }}>
          {/* Filas de fondo: hoy y el plan, a lo ancho de todo. */}
          <div className="pointer-events-none absolute inset-0">
            {buckets.map((b, i) => (
              <div
                key={b.key}
                className={cn(
                  "absolute inset-x-0 border-b border-border/60",
                  i === today && "bg-[color-mix(in_srgb,var(--tone-progress-bg)_10%,transparent)]",
                  i > today && "bg-muted/30"
                )}
                style={{ top: geo.top(i), height: geo.h(i) }}
              />
            ))}
          </div>

          {/* Métricas del tramo. */}
          <div className="sticky left-0 z-10 shrink-0 border-r border-border bg-card" style={{ width: METRICS_W }}>
            {buckets.map((b, i) => {
              const r = rows[i];
              const heavy = (r.branchesPerPerson ?? 0) > 1.5;
              return (
                <div
                  key={b.key}
                  className={cn(
                    "flex flex-col justify-center gap-1 px-3 text-xs",
                    i > today && "text-muted-foreground",
                    i === today && "bg-[color-mix(in_srgb,var(--tone-progress-bg)_10%,var(--card))]"
                  )}
                  style={{ height: geo.h(i) }}
                  title={
                    r.busiest && r.busiest.branches > 1
                      ? `${r.busiest.name} works on ${r.busiest.branches} branches`
                      : undefined
                  }
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate font-medium", i === today && "text-foreground")}>
                      {b.label}
                      {i === today && <span className="ml-1 text-[10px] uppercase tracking-wide">today</span>}
                    </span>
                    <span className="tabular-nums" title="Branches open in this sprint">
                      {r.open}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(r.open / maxOpen) * 100}%`,
                        background: i > today ? "var(--tone-info-bd)" : "var(--tone-progress-bg)",
                      }}
                    />
                  </div>
                  <div className="flex justify-between gap-2 tabular-nums text-muted-foreground">
                    <span title="Leaf tasks closed">✓ {r.done}</span>
                    <span
                      className={cn(heavy && "font-medium text-[var(--tone-warning-fg)]")}
                      title="People active · branches per person"
                    >
                      {r.people}p{r.branchesPerPerson !== null && ` · ${r.branchesPerPerson}/p`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* El grafo. */}
          <svg
            width={graphW}
            height={height}
            className="relative shrink-0"
            role="img"
            aria-label="Projects as branches over time"
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              <marker id="flow-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M0,0 L8,4 L0,8 z" fill="var(--muted-foreground)" />
              </marker>
              <marker id="flow-arrow-bad" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M0,0 L8,4 L0,8 z" fill="var(--tone-danger-fg)" />
              </marker>
            </defs>

            <line x1={TRUNK_X} y1={0} x2={TRUNK_X} y2={height} stroke="var(--muted-foreground)" strokeOpacity={0.45} strokeWidth={3} />

            {links.map((l) => {
              const a = branches.find((b) => b.id === l.fromId)!;
              const b = branches.find((x) => x.id === l.toId)!;
              const faded = dim(a.id) || dim(b.id);
              return (
                <path
                  key={`${l.fromId}>${l.toId}`}
                  d={curve(laneX(a.lane), rowY(l.fromBucket), laneX(b.lane), rowY(l.toBucket))}
                  fill="none"
                  stroke={l.conflict ? "var(--tone-danger-fg)" : "var(--muted-foreground)"}
                  strokeWidth={1.5}
                  strokeDasharray={l.derived ? "2 3" : "5 3"}
                  markerEnd={`url(#${l.conflict ? "flow-arrow-bad" : "flow-arrow"})`}
                  opacity={faded ? 0.15 : 0.9}
                >
                  <title>
                    {`${a.name} → ${b.name}${l.conflict ? " · started before its predecessor closed" : ""}${l.derived ? " (from task links)" : ""}`}
                  </title>
                </path>
              );
            })}

            {branches.map((b) => {
              const x = laneX(b.lane);
              const c = color(b);
              const faded = dim(b.id);
              const active = !b.closed && b.from <= today;
              return (
                <g
                  key={b.id}
                  opacity={faded ? 0.18 : b.cancelled ? 0.45 : 1}
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(b.id)}
                  onClick={() => router.push(`/projects/${b.id}`)}
                >
                  <title>{branchTitle(b)}</title>
                  {/* Área de toque más ancha que el trazo. */}
                  <rect x={x - LANE_W / 2} y={geo.top(b.from)} width={LANE_W} height={geo.top(b.to) + geo.h(b.to) - geo.top(b.from)} fill="transparent" />

                  {!b.clippedStart && (
                    <path d={curve(TRUNK_X, rowY(b.from) - ROW_H / 2 + 4, x, rowY(b.from))} fill="none" stroke={c} strokeWidth={2.5} />
                  )}
                  {segments(b, today, geo).map((s, i) => (
                    <line
                      key={i}
                      x1={x}
                      y1={s.y1}
                      x2={x}
                      y2={s.y2}
                      stroke={s.kind === "late" ? "var(--tone-danger-fg)" : c}
                      strokeWidth={s.kind === "plan" ? 2 : 3}
                      strokeDasharray={s.kind === "plan" ? "1 5" : s.kind === "late" ? "6 3" : undefined}
                      strokeLinecap="round"
                    />
                  ))}
                  {b.closed && !b.cancelled && !b.clippedEnd && (
                    <path d={curve(x, rowY(b.to), TRUNK_X, rowY(b.to) + ROW_H / 2 - 4)} fill="none" stroke={c} strokeWidth={2.5} />
                  )}

                  {b.marks.map((m) => (
                    <g key={m.bucket}>
                      {m.done > 0 && <circle cx={x} cy={rowY(m.bucket)} r={3 + Math.min(6, Math.sqrt(m.done) * 1.8)} fill={c} stroke="var(--card)" strokeWidth={1.5} />}
                      {m.overdue > 0 && (
                        <circle cx={x} cy={rowY(m.bucket)} r={9} fill="none" stroke="var(--tone-danger-fg)" strokeWidth={1.5} />
                      )}
                      {m.pending > 0 && m.done === 0 && (
                        <circle cx={x} cy={rowY(m.bucket)} r={3.5} fill="var(--card)" stroke={c} strokeWidth={1.5} />
                      )}
                    </g>
                  ))}

                  {/* La punta de lo que está en curso. */}
                  {active && (
                    <circle cx={x} cy={rowY(today)} r={5} fill="var(--card)" stroke={c} strokeWidth={2.5}>
                      <animate attributeName="r" values="5;7;5" dur="2.4s" repeatCount="indefinite" />
                    </circle>
                  )}
                  {b.cancelled && (
                    <path
                      d={`M${x - 4},${rowY(b.to) - 4} L${x + 4},${rowY(b.to) + 4} M${x + 4},${rowY(b.to) - 4} L${x - 4},${rowY(b.to) + 4}`}
                      stroke="var(--muted-foreground)"
                      strokeWidth={2}
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Qué se abre y qué se une en cada tramo. */}
          <div className="relative min-w-0 flex-1 border-l border-border">
            {buckets.map((bk, i) => (
              <div
                key={bk.key}
                className="flex flex-wrap content-center items-center gap-1 px-3"
                style={{ height: geo.h(i) }}
              >
                {chips[i].map(({ b, verb }) => (
                  <BranchChip key={`${verb}-${b.id}`} b={b} verb={verb} dim={dim(b.id)} onHover={setHover} />
                ))}
              </div>
            ))}
          </div>
        </div>

        {hovered && (
          <div className="pointer-events-none sticky bottom-3 left-0 z-20 ml-auto mr-3 w-72 rounded-md border border-border bg-card p-3 text-xs shadow-md">
            <p className="font-medium text-foreground">{hovered.name}</p>
            <p className="mt-1 text-muted-foreground">{branchTitle(hovered).split("\n").slice(1).join(" · ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function branchTitle(b: FlowBranch) {
  const state = b.overdue ? "overdue" : b.openEnded ? "no end date" : null;
  return [
    b.name,
    `${STATUS_LABEL[b.status] ?? b.status} · ${b.progress}%`,
    `${b.doneTasks} done · ${b.openTasks} open`,
    state,
  ]
    .filter(Boolean)
    .join("\n");
}

const CHIP_MARK: Record<Verb, (b: FlowBranch) => string> = {
  opens: () => "↳",
  merges: (b) => (b.cancelled ? "✕" : "✓"),
  running: (b) => (b.overdue ? "late" : `${b.progress}%`),
  continues: () => "↑",
};

function BranchChip({
  b,
  verb,
  dim,
  onHover,
}: {
  b: FlowBranch;
  verb: Verb;
  dim: boolean;
  onHover: (id: string | null) => void;
}) {
  return (
    <a
      href={`/projects/${b.id}`}
      onMouseEnter={() => onHover(b.id)}
      onMouseLeave={() => onHover(null)}
      className={cn(
        "inline-flex max-w-64 items-center gap-1.5 rounded-full border border-border bg-background px-2 py-px text-[11px] transition-opacity hover:bg-muted",
        dim && "opacity-30",
        verb === "running" && b.overdue && "border-[var(--tone-danger-bd)]",
        b.cancelled && "line-through"
      )}
      title={branchTitle(b)}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ background: color(b) }} />
      <span className="truncate">{b.name}</span>
      <span className="shrink-0 text-muted-foreground">{CHIP_MARK[verb](b)}</span>
    </a>
  );
}

function Legend() {
  const item = "inline-flex items-center gap-1.5";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--phase-1)" strokeWidth="3" /></svg>
        done
      </span>
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--phase-1)" strokeWidth="2" strokeDasharray="1 5" strokeLinecap="round" /></svg>
        planned
      </span>
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--tone-danger-fg)" strokeWidth="3" strokeDasharray="6 3" /></svg>
        past its end
      </span>
      <span className={item}>
        <svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="var(--phase-1)" /></svg>
        tasks closed (size = how many)
      </span>
      <span className={item}>
        <svg width="16" height="16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--tone-danger-fg)" strokeWidth="1.5" /></svg>
        tasks overdue
      </span>
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="5 3" /></svg>
        depends on
      </span>
      <span>Hover a branch to isolate it and its dependencies · click to open the project</span>
    </div>
  );
}
