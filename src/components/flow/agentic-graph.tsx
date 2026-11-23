"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/shared/empty-state";
import { TaskPanelHost } from "@/components/tasks/task-panel-host";
import { DAY, HOUR, type AgenticLayout, type Stage, type Ticket } from "@/modules/flow/agentic";

const DAY_H = 64;
const LANE_W = 22;
/** El tronco es `main`: de ahí sale cada ticket y ahí vuelve al mergearse. */
const TRUNK_X = 18;
const METRICS_W = 176;
const NAMES_MIN_W = 300;
const PALETTE = 8;
/** Ancho que ocupa un nombre, con su margen: sirve para saber cuántos entran por renglón. */
const CHIP_W = 150;

const laneX = (lane: number) => TRUNK_X + (lane + 1) * LANE_W;
const projectColor = (c: number) => `var(--phase-${c % PALETTE})`;

/** Cómo se dibuja cada etapa. Revisión en ámbar y punteada: es espera, no trabajo. */
const STAGE_STROKE: Record<Stage, { color: (t: Ticket) => string; dash?: string; width: number }> = {
  build: { color: (t) => projectColor(t.color), width: 3 },
  review: { color: () => "var(--tone-warning-fg)", dash: "4 3", width: 3 },
  blocked: { color: () => "var(--tone-danger-fg)", dash: "2 2", width: 3 },
  parked: { color: () => "var(--muted-foreground)", dash: "1 4", width: 2 },
};

export const fmtDuration = (ms: number | null) => {
  if (ms === null) return "—";
  const h = ms / HOUR;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))}m`;
  if (h < 36) return `${Math.round(h)}h`;
  const d = Math.floor(h / 24);
  const rest = Math.round(h - d * 24);
  return rest ? `${d}d ${rest}h` : `${d}d`;
};
const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);

type Verb = "running" | "opened" | "merged" | "cancelled" | "bounced";
type Chip = { t: Ticket; verb: Verb };

/**
 * Geometría vertical: un día es una franja de alto variable —crece si ese día
 * pasaron muchas cosas— y dentro de ella el tiempo es continuo. Lo más nuevo va
 * arriba, como en `git log`.
 */
function geometry(days: AgenticLayout["days"], chipCounts: number[], perLine: number) {
  const hs = chipCounts.map((c) => Math.max(DAY_H, 14 + Math.ceil(c / perLine) * 24));
  const tops: number[] = [];
  let acc = 0;
  for (const h of hs) {
    tops.push(acc);
    acc += h;
  }
  const y = (ms: number) => {
    const i = days.findIndex((d) => ms >= d.start && ms < d.end);
    if (i === -1) return ms >= days[0].end ? 0 : acc;
    return tops[i] + ((days[i].end - ms) / DAY) * hs[i];
  };
  return { y, top: (i: number) => tops[i], h: (i: number) => hs[i], height: acc };
}

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const my = (y1 + y2) / 2;
  return `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`;
};

export function AgenticGraph({ layout }: { layout: AgenticLayout }) {
  const [hover, setHover] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const { tickets, days, kpis, now } = layout;

  const chips = useMemo(() => {
    const out: Chip[][] = days.map(() => []);
    const dayOf = (ms: number) => days.findIndex((d) => ms >= d.start && ms < d.end);
    // Hoy, arriba de todo: qué está en vuelo.
    for (const t of tickets) if (t.open) out[0].push({ t, verb: "running" });
    for (const t of tickets) {
      const opened = dayOf(t.start);
      if (opened > 0 || (opened === 0 && !t.open)) out[opened].push({ t, verb: "opened" });
      if (!t.open) {
        const closed = dayOf(t.end);
        if (closed >= 0) out[closed].push({ t, verb: t.cancelled ? "cancelled" : "merged" });
      }
      for (let i = 1; i < t.segments.length; i++) {
        if (t.segments[i - 1].stage === "review" && t.segments[i].stage === "build") {
          const d = dayOf(t.segments[i].from);
          if (d >= 0) out[d].push({ t, verb: "bounced" });
        }
      }
    }
    return out;
  }, [tickets, days]);

  // El alto de cada día depende de cuántos nombres entran por renglón, y eso
  // del ancho real de la columna: se mide en vez de suponerlo.
  const [names, setNames] = useState<HTMLDivElement | null>(null);
  const [perLine, setPerLine] = useState(2);
  useEffect(() => {
    if (!names) return;
    const ro = new ResizeObserver(([e]) =>
      setPerLine(Math.max(1, Math.floor((e.contentRect.width - 24) / CHIP_W)))
    );
    ro.observe(names);
    return () => ro.disconnect();
  }, [names]);
  const geo = useMemo(
    () => geometry(days, chips.map((c) => c.length), perLine),
    [days, chips, perLine]
  );

  if (tickets.length === 0) {
    return (
      <EmptyState
        icon={Bot}
        title="No ticket moved in this window"
        description="A ticket shows up here when it goes to In progress. Agents that work through the Roadmap IT MCP server leave that trail on their own."
      />
    );
  }

  const graphW = laneX(Math.max(layout.lanes, 1) - 1) + LANE_W;
  const dim = (id: string) => hover !== null && hover !== id;
  const hovered = hover ? tickets.find((t) => t.id === hover) : null;
  const maxDay = Math.max(1, ...days.map((d) => d.building + d.review));
  const yNow = geo.y(now - 1);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        <Tile label="Agents building" value={kpis.inFlight} hint={kpis.leverage !== null ? `${kpis.leverage} per operator` : "nobody building"} tone="progress" />
        <Tile
          label="Waiting review"
          value={kpis.inReview}
          hint={kpis.oldestReviewMs !== null ? `oldest ${fmtDuration(kpis.oldestReviewMs)}` : "queue empty"}
          tone={(kpis.oldestReviewMs ?? 0) > DAY ? "warning" : "neutral"}
        />
        <Tile label="Merged · 7 days" value={kpis.merged7d} hint="tickets closed" tone="success" />
        <Tile label="Median cycle" value={fmtDuration(kpis.medianCycleMs)} hint="start to merge" />
        <Tile
          label="Time in review"
          value={pct(kpis.reviewShare)}
          hint="of the cycle, waiting on a person"
          tone={(kpis.reviewShare ?? 0) > 0.4 ? "warning" : "neutral"}
        />
        <Tile label="Rework" value={pct(kpis.reworkRate)} hint="merged after bouncing from review" />
        <Tile
          label="Stalled sessions"
          value={kpis.stalled}
          hint="building, no trail in 48h"
          tone={kpis.stalled > 0 ? "danger" : "neutral"}
        />
      </div>

      <Legend projects={layout.projects} />

      <div
        className="relative min-h-[28rem] flex-1 overflow-auto rounded-lg border border-border bg-card"
      >
        <div className="relative flex" style={{ height: geo.height, minWidth: METRICS_W + graphW + NAMES_MIN_W }}>
          <div className="pointer-events-none absolute inset-0">
            {days.map((d, i) => (
              <div
                key={d.day}
                className={cn(
                  "absolute inset-x-0 border-b border-border/60",
                  i === 0 && "bg-[color-mix(in_srgb,var(--tone-progress-bg)_8%,transparent)]"
                )}
                style={{ top: geo.top(i), height: geo.h(i) }}
              />
            ))}
          </div>

          {/* Métricas del día. */}
          <div className="sticky left-0 z-10 shrink-0 border-r border-border bg-card" style={{ width: METRICS_W }}>
            {days.map((d, i) => {
              // Más en revisión que construyendo: la cola es de personas, no de agentes.
              const humanBound = d.review > d.building && d.review > 0;
              return (
                <div
                  key={d.day}
                  className={cn(
                    "flex flex-col justify-center gap-1 px-3 text-xs",
                    i === 0 && "bg-[color-mix(in_srgb,var(--tone-progress-bg)_8%,var(--card))]"
                  )}
                  style={{ height: geo.h(i) }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">
                      {dayLabel(d.day, i)}
                    </span>
                    <span className="tabular-nums text-muted-foreground" title="Tickets merged">
                      ✓ {d.merged}
                    </span>
                  </div>
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-muted" title={`${d.building} building · ${d.review} in review`}>
                    <div style={{ width: `${(d.building / maxDay) * 100}%`, background: "var(--tone-progress-bg)" }} />
                    <div style={{ width: `${(d.review / maxDay) * 100}%`, background: "var(--tone-warning-fg)" }} />
                  </div>
                  <div className="flex justify-between gap-2 tabular-nums text-muted-foreground">
                    <span>
                      {d.building}▸ <span className={cn(humanBound && "font-medium text-[var(--tone-warning-fg)]")}>{d.review}◇</span>
                    </span>
                    <span title="Operators with an agent building · tickets per operator">
                      {d.operators}op{d.perOperator !== null && ` · ×${d.perOperator}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <svg
            width={graphW}
            height={geo.height}
            className="relative shrink-0"
            role="img"
            aria-label="Tickets as branches off main"
            onMouseLeave={() => setHover(null)}
          >
            <line x1={TRUNK_X} y1={0} x2={TRUNK_X} y2={geo.height} stroke="var(--muted-foreground)" strokeOpacity={0.45} strokeWidth={3} />
            <text x={TRUNK_X + 5} y={11} fontSize={10} fill="var(--muted-foreground)">main</text>

            {tickets.map((t) => {
              const x = laneX(t.lane);
              const c = projectColor(t.color);
              const y0 = t.clipped ? geo.height : geo.y(t.start);
              const y1 = t.open ? yNow : geo.y(t.end);
              return (
                <g
                  key={t.id}
                  opacity={dim(t.id) ? 0.15 : t.cancelled ? 0.45 : 1}
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(t.id)}
                  onClick={() => setOpenTask(t.id)}
                >
                  <title>{ticketTitle(t, now)}</title>
                  <rect x={x - LANE_W / 2} y={Math.min(y0, y1) - 6} width={LANE_W} height={Math.abs(y0 - y1) + 12} fill="transparent" />

                  {!t.clipped && <path d={curve(TRUNK_X, y0 + 10, x, y0)} fill="none" stroke={c} strokeWidth={2} />}
                  {t.segments.map((s, i) => {
                    const st = STAGE_STROKE[s.stage];
                    return (
                      <line
                        key={i}
                        x1={x}
                        x2={x}
                        y1={Math.min(geo.y(s.from), y0)}
                        y2={s.to >= now ? yNow : geo.y(s.to)}
                        stroke={st.color(t)}
                        strokeWidth={st.width}
                        strokeDasharray={st.dash}
                      />
                    );
                  })}
                  {t.merged && <path d={curve(x, y1, TRUNK_X, y1 - 10)} fill="none" stroke={c} strokeWidth={2} />}

                  {t.notes.map((n, i) => (
                    <circle key={i} cx={x} cy={geo.y(n)} r={2.5} fill={c} stroke="var(--card)" strokeWidth={1} />
                  ))}
                  {t.segments.slice(1).map((s, i) =>
                    t.segments[i].stage === "review" && s.stage === "build" ? (
                      <circle key={`b${i}`} cx={x} cy={geo.y(s.from)} r={5.5} fill="none" stroke="var(--tone-warning-fg)" strokeWidth={1.5} />
                    ) : null
                  )}

                  {t.open && !t.stalled && t.stage === "build" && (
                    <circle cx={x} cy={yNow} r={4.5} fill="var(--card)" stroke={c} strokeWidth={2.5}>
                      <animate attributeName="r" values="4.5;6.5;4.5" dur="2s" repeatCount="indefinite" />
                    </circle>
                  )}
                  {t.open && t.stage === "review" && (
                    <rect x={x - 4.5} y={yNow - 4.5} width={9} height={9} transform={`rotate(45 ${x} ${yNow})`} fill="var(--card)" stroke="var(--tone-warning-fg)" strokeWidth={2} />
                  )}
                  {t.open && t.stalled && (
                    <circle cx={x} cy={yNow} r={4.5} fill="var(--card)" stroke="var(--muted-foreground)" strokeWidth={2} strokeDasharray="2 2" />
                  )}
                  {t.cancelled && (
                    <path d={`M${x - 4},${y1 - 4} L${x + 4},${y1 + 4} M${x + 4},${y1 - 4} L${x - 4},${y1 + 4}`} stroke="var(--muted-foreground)" strokeWidth={2} />
                  )}
                </g>
              );
            })}
          </svg>

          <div ref={setNames} className="relative min-w-0 flex-1 border-l border-border">
            {days.map((d, i) => (
              <div key={d.day} className="flex flex-wrap content-center items-center gap-1 px-3" style={{ height: geo.h(i) }}>
                {chips[i].map(({ t, verb }) => (
                  <TicketChip
                    key={`${verb}-${t.id}`}
                    t={t}
                    verb={verb}
                    now={now}
                    dim={dim(t.id)}
                    onHover={setHover}
                    onOpen={setOpenTask}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {hovered && (
          <div className="pointer-events-none sticky bottom-3 left-0 z-20 ml-auto mr-3 w-80 rounded-md border border-border bg-card p-3 text-xs shadow-md">
            <p className="font-medium text-foreground">
              {hovered.code && <span className="mr-1 text-muted-foreground">{hovered.code}</span>}
              {hovered.title}
            </p>
            <p className="mt-1 text-muted-foreground">{ticketTitle(hovered, now).split("\n").slice(1).join(" · ")}</p>
          </div>
        )}
      </div>

      {openTask && <TaskPanelHost taskId={openTask} onClose={() => setOpenTask(null)} />}
    </div>
  );
}

const STAGE_LABEL: Record<Stage, string> = {
  build: "building",
  review: "waiting review",
  blocked: "blocked",
  parked: "parked",
};

function ticketTitle(t: Ticket, now: number) {
  const state = t.open
    ? t.stalled
      ? "stalled"
      : STAGE_LABEL[t.stage ?? "build"]
    : t.cancelled
      ? "cancelled"
      : `merged in ${fmtDuration(t.end - t.start)}`;
  return [
    `${t.code ? `${t.code} ` : ""}${t.title}`,
    t.projectName,
    t.owner ? `operated by ${t.owner.name}` : "no owner",
    state,
    t.open ? `open ${fmtDuration(now - t.start)}` : null,
    t.reviewMs > 0 ? `${fmtDuration(t.reviewMs)} in review` : null,
    t.rework > 0 ? `bounced ${t.rework}×` : null,
    t.agentic ? `${t.notes.length} agent notes` : "no agent trail",
  ]
    .filter(Boolean)
    .join("\n");
}

function dayLabel(day: string, i: number) {
  if (i === 0) return "Today";
  if (i === 1) return "Yesterday";
  const d = new Date(`${day}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

const CHIP_MARK: Record<Verb, (t: Ticket, now: number) => string> = {
  running: (t, now) =>
    t.stalled ? "stalled" : t.stage === "review" ? `◇ ${fmtDuration(now - (t.segments.at(-1)?.from ?? now))}` : `▸ ${fmtDuration(now - t.start)}`,
  opened: () => "↳",
  merged: (t) => `✓ ${fmtDuration(t.end - t.start)}`,
  cancelled: () => "✕",
  bounced: () => "↺",
};

function TicketChip({
  t,
  verb,
  now,
  dim,
  onHover,
  onOpen,
}: {
  t: Ticket;
  verb: Verb;
  now: number;
  dim: boolean;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(t.id)}
      onMouseEnter={() => onHover(t.id)}
      onMouseLeave={() => onHover(null)}
      className={cn(
        "inline-flex max-w-[140px] items-center gap-1.5 rounded-full border border-border bg-background px-2 py-px text-[11px] transition-opacity hover:bg-muted",
        dim && "opacity-30",
        verb === "running" && t.stage === "review" && "border-[var(--tone-warning-bd)]",
        verb === "running" && t.stalled && "border-dashed",
        t.cancelled && verb === "cancelled" && "line-through"
      )}
      title={ticketTitle(t, now)}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ background: projectColor(t.color) }} />
      <span className="truncate">{t.code ?? t.title}</span>
      {!t.agentic && <span className="shrink-0 text-muted-foreground" title="No agent trail: moved by hand">✋</span>}
      <span className="shrink-0 text-muted-foreground">{CHIP_MARK[verb](t, now)}</span>
    </button>
  );
}

function Tile({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  hint: string;
  tone?: "neutral" | "progress" | "warning" | "danger" | "success";
}) {
  const accent: Record<string, string> = {
    neutral: "var(--border)",
    progress: "var(--tone-progress-bg)",
    warning: "var(--tone-warning-fg)",
    danger: "var(--tone-danger-fg)",
    success: "var(--tone-success-fg)",
  };
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2" style={{ borderLeft: `3px solid ${accent[tone]}` }}>
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      <p className="truncate text-[11px] text-muted-foreground" title={hint}>{hint}</p>
    </div>
  );
}

function Legend({ projects }: { projects: AgenticLayout["projects"] }) {
  const item = "inline-flex items-center gap-1.5";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--phase-1)" strokeWidth="3" /></svg>
        agent building
      </span>
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--tone-warning-fg)" strokeWidth="3" strokeDasharray="4 3" /></svg>
        waiting review
      </span>
      <span className={item}>
        <svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="var(--tone-danger-fg)" strokeWidth="3" strokeDasharray="2 2" /></svg>
        blocked
      </span>
      <span className={item}>
        <svg width="10" height="10"><circle cx="5" cy="5" r="2.5" fill="var(--phase-1)" /></svg>
        agent note
      </span>
      <span className={item}>
        <svg width="14" height="14"><circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--tone-warning-fg)" strokeWidth="1.5" /></svg>
        bounced from review
      </span>
      <span className={item}>✋ moved by hand</span>
      <span className="mx-1 h-3 w-px bg-border" />
      {projects.map((p) => (
        <span key={p.id} className={item}>
          <span className="size-2 rounded-full" style={{ background: projectColor(p.color) }} />
          {p.name}
        </span>
      ))}
    </div>
  );
}
