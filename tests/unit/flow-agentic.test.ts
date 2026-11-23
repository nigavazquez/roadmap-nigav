/**
 * Tickets como ramas: etapas desde las transiciones, retrabajo, sesiones
 * colgadas y la palanca por operador.
 *
 * Las transiciones son las que deja el ciclo `platform-flow`: `/ticket` pone
 * IN_PROGRESS, `/pr` pone IN_REVIEW y `/cierre` pone COMPLETED.
 */
import { describe, expect, it } from "vitest";
import {
  buildAgenticLayout,
  DAY,
  HOUR,
  type TicketInput,
} from "@/modules/flow/agentic";

// Lunes 28/09/2026, 12:00 en Buenos Aires.
const NOW = Date.parse("2026-09-28T15:00:00Z");
const ago = (h: number) => NOW - h * HOUR;

const pablo = { id: "u-pablo", name: "Pablo" };
const nico = { id: "u-nico", name: "Nico" };

const ticket = (id: string, extra: Partial<TicketInput> = {}): TicketInput => ({
  id,
  code: id.toUpperCase(),
  title: `Ticket ${id}`,
  projectId: "p1",
  projectName: "Plataforma",
  status: "IN_PROGRESS",
  owner: pablo,
  transitions: [],
  agentNotes: [],
  completedAt: null,
  ...extra,
});

const layout = (tickets: TicketInput[], windowDays = 14) =>
  buildAgenticLayout({ tickets, now: NOW, windowDays, offsetMinutes: -180 });

describe("traza de un ticket", () => {
  it("construye, revisa, vuelve a construir y se mergea", () => {
    const l = layout([
      ticket("a", {
        status: "COMPLETED",
        transitions: [
          { at: ago(50), to: "IN_PROGRESS" },
          { at: ago(40), to: "IN_REVIEW" },
          { at: ago(30), to: "IN_PROGRESS" },
          { at: ago(20), to: "IN_REVIEW" },
          { at: ago(10), to: "COMPLETED" },
        ],
      }),
    ]);
    const t = l.tickets[0];
    expect(t.segments.map((s) => s.stage)).toEqual(["build", "review", "build", "review"]);
    expect([t.start, t.end, t.merged, t.open, t.rework]).toEqual([ago(50), ago(10), true, false, 1]);
    expect(t.reviewMs).toBe(20 * HOUR);
    expect(l.kpis.reviewShare).toBe(0.5);
    expect(l.kpis.reworkRate).toBe(1);
    expect(l.kpis.medianCycleMs).toBe(40 * HOUR);
  });

  it("lo que no arrancó no abre rama, aunque haya pasado por planificado", () => {
    const l = layout([
      ticket("a", { status: "PLANNED", transitions: [{ at: ago(5), to: "PLANNED" }] }),
    ]);
    expect(l.tickets).toEqual([]);
    expect(l.untraceable).toBe(0);
  });

  it("sin transiciones no se dibuja, y si está abierto se declara", () => {
    const l = layout([
      ticket("importado", { status: "COMPLETED", completedAt: ago(24) }),
      ticket("mudo", { status: "IN_PROGRESS" }),
    ]);
    expect(l.tickets).toEqual([]);
    expect(l.untraceable).toBe(1);
  });

  it("si el estado actual es terminal pero falta la transición, cierra igual", () => {
    const t = layout([
      ticket("a", {
        status: "COMPLETED",
        completedAt: ago(2),
        transitions: [{ at: ago(8), to: "IN_PROGRESS" }],
      }),
    ]).tickets[0];
    expect([t.open, t.end, t.segments.length]).toEqual([false, ago(2), 1]);
  });

  it("lo cerrado antes de la ventana no se dibuja; lo que empezó antes, se recorta", () => {
    const l = layout(
      [
        ticket("viejo", {
          status: "COMPLETED",
          transitions: [
            { at: ago(24 * 30), to: "IN_PROGRESS" },
            { at: ago(24 * 20), to: "COMPLETED" },
          ],
        }),
        ticket("largo", { transitions: [{ at: ago(24 * 20), to: "IN_PROGRESS" }], agentNotes: [ago(1)] }),
      ],
      7
    );
    expect(l.tickets.map((t) => [t.id, t.clipped])).toEqual([["largo", true]]);
  });
});

describe("sesiones colgadas", () => {
  it("en construcción y sin rastro del agente hace dos días", () => {
    const l = layout([
      ticket("colgado", { transitions: [{ at: ago(80), to: "IN_PROGRESS" }], agentNotes: [ago(60)] }),
      ticket("vivo", { transitions: [{ at: ago(80), to: "IN_PROGRESS" }], agentNotes: [ago(3)] }),
      // Una persona que tarda no es una sesión colgada.
      ticket("aMano", { transitions: [{ at: ago(80), to: "IN_PROGRESS" }] }),
      // Esperar revisión no es estar colgado: es esperar a una persona.
      ticket("esperando", {
        transitions: [
          { at: ago(90), to: "IN_PROGRESS" },
          { at: ago(80), to: "IN_REVIEW" },
        ],
      }),
    ]);
    const s = Object.fromEntries(l.tickets.map((t) => [t.id, t.stalled]));
    expect(s).toEqual({ colgado: true, vivo: false, esperando: false, aMano: false });
    expect(l.kpis.stalled).toBe(1);
    expect(l.kpis.inReview).toBe(1);
    expect(l.kpis.oldestReviewMs).toBe(80 * HOUR);
  });
});

describe("palanca por operador", () => {
  it("Pablo sostiene tres agentes a la vez y Nico uno", () => {
    const building = (id: string, owner = pablo) =>
      ticket(id, { owner, transitions: [{ at: ago(5), to: "IN_PROGRESS" }], agentNotes: [ago(1)] });
    const l = layout([building("a"), building("b"), building("c"), building("d", nico)]);
    expect([l.kpis.inFlight, l.kpis.leverage]).toEqual([4, 2]);
    const hoy = l.days[0];
    expect([hoy.building, hoy.operators, hoy.perOperator]).toEqual([4, 2, 2]);
    expect(new Set(l.tickets.map((t) => t.lane)).size).toBe(4);
  });

  it("reusa el carril de un ticket mergeado", () => {
    const l = layout([
      ticket("a", {
        status: "COMPLETED",
        transitions: [
          { at: ago(30), to: "IN_PROGRESS" },
          { at: ago(20), to: "COMPLETED" },
        ],
      }),
      ticket("b", { transitions: [{ at: ago(10), to: "IN_PROGRESS" }] }),
    ]);
    expect(l.tickets.map((t) => t.lane)).toEqual([0, 0]);
    expect(l.lanes).toBe(1);
  });
});

describe("días", () => {
  it("cortan a medianoche de Buenos Aires, del más nuevo al más viejo", () => {
    const l = layout([], 3);
    expect(l.days.map((d) => d.day)).toEqual(["2026-09-28", "2026-09-27", "2026-09-26"]);
    expect(l.days[0].start).toBe(Date.parse("2026-09-28T03:00:00Z"));
    expect(l.days[0].end - l.days[0].start).toBe(DAY);
  });

  it("cuenta mergeados en el día en que se unieron", () => {
    const l = layout([
      ticket("a", {
        status: "COMPLETED",
        transitions: [
          { at: ago(30), to: "IN_PROGRESS" },
          { at: ago(2), to: "COMPLETED" },
        ],
      }),
    ]);
    expect([l.days[0].merged, l.days[1].merged, l.kpis.merged7d]).toEqual([1, 0, 1]);
  });
});
