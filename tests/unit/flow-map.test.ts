/**
 * El proyecto como mapa: olas, frontera, camino crítico y el estado de los
 * agentes sobre cada nodo.
 *
 * El caso base es una cadena corta con una bifurcación: diseñar, después dos
 * cosas en paralelo (infra y pipeline), y al final integrar. Es la forma de un
 * proyecto de Plataforma cuando sí carga precedencias.
 */
import { describe, expect, it } from "vitest";
import {
  buildMiniGraph,
  buildProjectMap,
  miniTone,
  STALL_MS,
  type MapTaskInput,
} from "@/modules/flow/map";

const NOW = Date.parse("2026-09-28T15:00:00Z");
const DAY = 24 * 3_600_000;
const ana = { id: "u-ana", name: "Ana" };

const task = (id: string, extra: Partial<MapTaskInput> = {}): MapTaskInput => ({
  id,
  code: id.toUpperCase(),
  title: `Tarea ${id}`,
  status: "NOT_STARTED",
  phaseId: null,
  parentId: null,
  owner: null,
  agentNotes: 0,
  lastTrace: NOW,
  dueOn: null,
  ...extra,
});

const map = (tasks: MapTaskInput[], relations: [string, string][] = [], phases = [] as { id: string; name: string; order: number }[]) =>
  buildProjectMap({
    tasks,
    phases,
    relations: relations.map(([fromId, toId]) => ({ fromId, toId })),
    now: NOW,
  });

const node = (m: ReturnType<typeof map>, id: string) => m.nodes.find((n) => n.id === id)!;

describe("olas y frontera", () => {
  const cadena = (statuses: Record<string, string>) =>
    map(
      ["diseno", "infra", "pipeline", "integrar"].map((id) => task(id, { status: statuses[id] ?? "NOT_STARTED" })),
      [
        ["diseno", "infra"],
        ["diseno", "pipeline"],
        ["infra", "integrar"],
        ["pipeline", "integrar"],
      ]
    );

  it("lo que se puede hacer a la vez queda en la misma ola", () => {
    const m = cadena({});
    expect(m.nodes.map((n) => [n.id, n.wave])).toEqual([
      ["diseno", 0],
      ["infra", 1],
      ["pipeline", 1],
      ["integrar", 2],
    ]);
    expect(m.waves).toBe(3);
  });

  it("al cerrar el diseño, infra y pipeline pasan a la frontera", () => {
    const m = cadena({ diseno: "COMPLETED" });
    expect(["infra", "pipeline", "integrar"].map((id) => node(m, id).state)).toEqual([
      "ready",
      "ready",
      "waiting",
    ]);
    expect(node(m, "integrar").pendingDeps).toBe(2);
    expect([m.summary.ready, m.summary.progress]).toEqual([2, 25]);
    expect(m.edges.filter((e) => e.kind === "met")).toHaveLength(2);
  });

  it("una sucesora que arrancó con la predecesora abierta viola la precedencia", () => {
    const m = cadena({ diseno: "IN_PROGRESS", infra: "IN_PROGRESS" });
    expect(m.edges.find((e) => e.fromId === "diseno" && e.toId === "infra")!.kind).toBe("violated");
    expect(m.edges.find((e) => e.fromId === "diseno" && e.toId === "pipeline")!.kind).toBe("open");
  });

  it("trabada esperando a su predecesora no es violarla", () => {
    const m = cadena({ diseno: "IN_PROGRESS", infra: "BLOCKED" });
    expect(m.edges.find((e) => e.fromId === "diseno" && e.toId === "infra")!.kind).toBe("open");
  });

  it("camino crítico y cuánto habilita cada una", () => {
    const m = cadena({});
    expect(m.summary.remainingWaves).toBe(3);
    expect(m.nodes.filter((n) => n.critical).map((n) => n.id)).toEqual([
      "diseno",
      "infra",
      "pipeline",
      "integrar",
    ]);
    expect(node(m, "diseno").unlocks).toBe(3);
    expect(node(m, "infra").unlocks).toBe(1);
  });
});

describe("holgura", () => {
  it("con duraciones: la rama corta tiene holgura, la larga es crítica", () => {
    const m = map(
      [
        task("diseno", { estimatedHours: 8 }),
        task("infra", { estimatedHours: 40 }),
        task("pipeline", { estimatedHours: 16 }),
        task("integrar"),
      ],
      [
        ["diseno", "infra"],
        ["diseno", "pipeline"],
        ["infra", "integrar"],
        ["pipeline", "integrar"],
      ]
    );
    // diseño 1d → infra 5d → integrar 1d (asumido) = 7 días.
    expect(m.summary.criticalDays).toBe(7);
    expect(node(m, "pipeline").slackDays).toBe(3);
    expect(m.nodes.filter((n) => n.critical).map((n) => n.id)).toEqual(["diseno", "infra", "integrar"]);
    expect([node(m, "integrar").assumedDuration, m.summary.assumedDurations]).toEqual([true, 1]);
    // infra es 5 de 7 días: explica más de la mitad del camino.
    expect(m.summary.dominant).toEqual({ id: "infra", code: "INFRA", days: 5 });
  });

  it("sin horas usa el rango de fechas, y lo cerrado dura cero", () => {
    const m = map(
      [
        task("hecha", { status: "COMPLETED", estimatedHours: 80 }),
        task("fechas", { startOn: NOW, dueOn: NOW + 2 * DAY }),
      ],
      [["hecha", "fechas"]]
    );
    expect([node(m, "hecha").durationDays, node(m, "hecha").slackDays]).toEqual([0, null]);
    expect(node(m, "fechas").durationDays).toBe(3);
  });
});

describe("sin precedencias", () => {
  it("todo en la primera ola, todo lo no arrancado en la frontera, sin camino crítico", () => {
    const m = map([task("a"), task("b", { status: "IN_PROGRESS" }), task("c", { status: "COMPLETED" })]);
    expect(m.waves).toBe(1);
    expect(node(m, "a").state).toBe("ready");
    expect(m.nodes.some((n) => n.critical)).toBe(false);
  });
});

describe("subtareas", () => {
  it("la madre no es nodo, y una precedencia sobre ella vale para sus hojas", () => {
    const m = map(
      [task("madre"), task("h1", { parentId: "madre" }), task("h2", { parentId: "madre" }), task("despues")],
      [["madre", "despues"]]
    );
    expect(m.nodes.map((n) => n.id).sort()).toEqual(["despues", "h1", "h2"]);
    expect(node(m, "despues").pendingDeps).toBe(2);
    expect(node(m, "h1").parentTitle).toBe("Tarea madre");
  });
});

describe("agentes", () => {
  it("construyendo con rastro reciente cuenta como agente activo; sin rastro hace dos días, colgado", () => {
    const m = map([
      task("vivo", { status: "IN_PROGRESS", owner: ana, agentNotes: 3, lastTrace: NOW - 3_600_000 }),
      task("colgado", { status: "IN_PROGRESS", owner: ana, agentNotes: 1, lastTrace: NOW - STALL_MS - 1 }),
      task("aMano", { status: "IN_PROGRESS", owner: ana, lastTrace: NOW - STALL_MS * 3 }),
    ]);
    expect(m.nodes.map((n) => [n.id, n.agentic, n.stalled])).toEqual([
      ["vivo", true, false],
      ["colgado", true, true],
      ["aMano", false, false],
    ]);
    expect([m.summary.agentsBuilding, m.summary.stalled, m.summary.building]).toEqual([1, 1, 3]);
  });
});

describe("carriles", () => {
  it("por fase en su orden, y lo que no tiene fase al final", () => {
    const m = map(
      [task("a", { phaseId: "f2" }), task("b", { phaseId: "f1" }), task("c"), task("d", { phaseId: "borrada" })],
      [],
      [
        { id: "f2", name: "Build", order: 2 },
        { id: "f1", name: "Discovery", order: 1 },
        { id: "f3", name: "Vacía", order: 3 },
      ]
    );
    expect(m.lanes.map((l) => l.name)).toEqual(["Discovery", "Build", "No phase"]);
    expect(node(m, "d").lane).toBe(node(m, "c").lane);
  });

  it("lo cancelado no suma ni resta al avance", () => {
    const m = map([task("a", { status: "COMPLETED" }), task("b", { status: "CANCELLED" })]);
    expect(m.summary.progress).toBe(100);
  });
});

describe("miniatura", () => {
  it("colorea por lo que pide atención: bloqueado, después atrasado", () => {
    const m = map([
      task("hecha", { status: "COMPLETED", dueOn: NOW - DAY }),
      task("tarde", { status: "IN_PROGRESS", dueOn: NOW - DAY }),
      task("trabada", { status: "BLOCKED", dueOn: NOW - DAY }),
      // Vence hoy: todavía no está atrasada.
      task("andando", { status: "IN_REVIEW", dueOn: NOW - 3_600_000 }),
      task("pendiente"),
    ]);
    expect(m.nodes.map((n) => [n.id, miniTone(n)])).toEqual([
      ["hecha", "done"],
      ["tarde", "late"],
      ["trabada", "blocked"],
      ["andando", "working"],
      ["pendiente", "pending"],
    ]);
    expect(m.summary.overdue).toBe(2);
  });

  it("proyecto, fases y tareas como árbol, más las precedencias; determinista y dentro de la caja", () => {
    const m = map(
      [task("a", { phaseId: "f1" }), task("b", { phaseId: "f1" }), task("c", { phaseId: "f2" }), task("x", { status: "CANCELLED", phaseId: "f2" })],
      [["a", "c"]],
      [
        { id: "f1", name: "Uno", order: 1 },
        { id: "f2", name: "Dos", order: 2 },
      ]
    );
    const g = buildMiniGraph(m);
    expect(g.nodes.map((n) => n.tone)).toEqual(["root", "hub", "hub", "pending", "pending", "pending"]);
    // Dos fases al proyecto y tres tareas a su fase; la cancelada no entra.
    expect(g.links.filter((l) => l.kind === "tree")).toHaveLength(5);
    expect(g.links.filter((l) => l.kind === "dep")).toHaveLength(1);
    expect(buildMiniGraph(m)).toEqual(g);
    // Cada fase lleva su resumen; la cancelada no cuenta.
    expect(g.nodes[1].phase).toEqual({ name: "Uno", total: 2, done: 0, working: 0, late: 0, blocked: 0, pending: 2 });
    expect(g.nodes[2].phase?.total).toBe(1);
    for (const p of g.nodes) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
  });

  it("con una sola fase las tareas cuelgan del proyecto, sin nodos de fase", () => {
    const g = buildMiniGraph(map([task("a"), task("b")]));
    expect(g.nodes.map((n) => n.tone)).toEqual(["root", "pending", "pending"]);
    expect(g.links.every((l) => l.a === 0)).toBe(true);
  });

  it("no deja tareas encimadas", () => {
    const tasks = Array.from({ length: 60 }, (_, i) => task(`t${i}`, { phaseId: `f${i % 12}` }));
    const phases = Array.from({ length: 12 }, (_, i) => ({ id: `f${i}`, name: `F${i}`, order: i }));
    const g = buildMiniGraph(map(tasks, [], phases));
    const pts = g.nodes.filter((n) => n.tone !== "root" && n.tone !== "hub").map((n) => ({ x: n.x * 280, y: n.y * 130 }));
    let overlaps = 0;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++)
        if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < g.r * 1.5) overlaps++;
    expect(overlaps).toBe(0);
  });
});
