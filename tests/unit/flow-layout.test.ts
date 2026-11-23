/**
 * El grafo de ramas: carriles, paralelismo por tramo y paralelismo aparente.
 *
 * El caso base son cuatro sprints de dos semanas y un equipo de dos personas
 * con tres proyectos abiertos a la vez, que es la forma que tiene Plataforma:
 * mucho en paralelo, poca gente, casi ninguna dependencia declarada.
 */
import { describe, expect, it } from "vitest";
import {
  bucketIndex,
  buildBuckets,
  buildFlowLayout,
  type FlowProjectInput,
  type FlowTaskInput,
} from "@/modules/flow/layout";

const buckets = [
  { key: "s1", label: "S1", start: "2026-08-03", end: "2026-08-14" },
  { key: "s2", label: "S2", start: "2026-08-17", end: "2026-08-28" },
  { key: "s3", label: "S3", start: "2026-08-31", end: "2026-09-11" },
  { key: "s4", label: "S4", start: "2026-09-14", end: "2026-09-25" },
  { key: "s5", label: "S5", start: "2026-09-28", end: "2026-10-09" },
];
const today = "2026-09-28"; // S5

const ana = { id: "u-ana", name: "Ana" };
const beto = { id: "u-beto", name: "Beto" };

const task = (id: string, extra: Partial<FlowTaskInput> = {}): FlowTaskInput => ({
  id,
  parentId: null,
  status: "NOT_STARTED",
  startOn: null,
  dueOn: null,
  completedOn: null,
  owner: null,
  ...extra,
});

const project = (id: string, extra: Partial<FlowProjectInput> = {}): FlowProjectInput => ({
  id,
  name: id.toUpperCase(),
  status: "IN_PROGRESS",
  progress: 0,
  start: null,
  end: null,
  tasks: [],
  ...extra,
});

const layout = (projects: FlowProjectInput[], edges = [] as { fromId: string; toId: string; derived: boolean }[]) =>
  buildFlowLayout({ projects, edges, buckets, today });

describe("bucketIndex", () => {
  it("ubica, y manda el fin de semana entre sprints al siguiente", () => {
    expect(bucketIndex(buckets, "2026-08-03")).toBe(0);
    expect(bucketIndex(buckets, "2026-08-15")).toBe(1);
    expect(bucketIndex(buckets, "2026-07-01")).toBe(-1);
    expect(bucketIndex(buckets, "2026-12-01")).toBe(buckets.length);
  });
});

describe("ramas", () => {
  it("una cerrada va de su inicio a su fin; una abierta llega hasta hoy aunque su plan termine antes", () => {
    const l = layout([
      project("a", { status: "COMPLETED", start: "2026-08-03", end: "2026-08-20" }),
      project("b", { start: "2026-08-17", end: "2026-09-01" }),
    ]);
    const a = l.branches.find((b) => b.id === "a")!;
    const b = l.branches.find((b) => b.id === "b")!;
    expect([a.from, a.to, a.closed, a.overdue]).toEqual([0, 1, true, false]);
    expect([b.from, b.planEnd, b.to, b.overdue]).toEqual([1, 2, 4, true]);
  });

  it("sin fechas propias toma el rango de sus tareas, y sin ninguna se declara", () => {
    const l = layout([
      project("a", { tasks: [task("t1", { dueOn: "2026-08-20" }), task("t2", { dueOn: "2026-10-01" })] }),
      project("nada"),
    ]);
    expect(l.branches.map((b) => [b.id, b.from, b.to])).toEqual([["a", 1, 4]]);
    expect(l.undated).toEqual(["NADA"]);
  });

  it("abierta y sin fin comprometido se dibuja hasta hoy", () => {
    const b = layout([project("a", { start: "2026-08-03" })]).branches[0];
    expect([b.to, b.openEnded, b.overdue]).toEqual([4, true, false]);
  });

  it("recorta lo que cae fuera de la ventana y lo marca", () => {
    const b = layout([
      project("a", { status: "COMPLETED", start: "2026-06-01", end: "2026-08-05" }),
    ]).branches[0];
    expect([b.from, b.to, b.clippedStart, b.clippedEnd]).toEqual([0, 0, true, false]);
  });

  it("lo que cae entero fuera de la ventana no se dibuja, ni se declara sin fechas", () => {
    const l = layout([
      project("vieja", { status: "COMPLETED", start: "2026-01-05", end: "2026-03-01" }),
      project("futura", { status: "PLANNED", start: "2027-01-04", end: "2027-02-01" }),
    ]);
    expect([l.branches.length, l.undated.length]).toEqual([0, 0]);
  });
});

describe("carriles", () => {
  it("reusa el carril que se liberó, y abre uno nuevo sólo si hace falta", () => {
    const l = layout([
      project("a", { status: "COMPLETED", start: "2026-08-03", end: "2026-08-10" }),
      project("b", { start: "2026-08-03", end: "2026-10-01" }),
      project("c", { start: "2026-08-17", end: "2026-10-01" }),
    ]);
    const lane = Object.fromEntries(l.branches.map((b) => [b.id, b.lane]));
    expect(lane).toEqual({ a: 0, b: 1, c: 0 });
    expect(l.lanes).toBe(2);
  });

  it("una sucesora hereda el carril libre de su predecesora", () => {
    const l = layout(
      [
        project("x", { status: "COMPLETED", start: "2026-08-03", end: "2026-08-10" }),
        project("a", { status: "COMPLETED", start: "2026-08-03", end: "2026-08-10" }),
        project("b", { start: "2026-08-17", end: "2026-10-01" }),
      ],
      [{ fromId: "x", toId: "b", derived: false }]
    );
    const lane = Object.fromEntries(l.branches.map((b) => [b.id, b.lane]));
    expect(lane.b).toBe(lane.x);
    expect(lane.b).not.toBe(0);
  });
});

describe("dependencias", () => {
  it("marca como conflicto a la sucesora que arrancó antes del cierre de su predecesora", () => {
    const l = layout(
      [
        project("a", { start: "2026-08-03", end: "2026-09-10" }),
        project("b", { start: "2026-08-17", end: "2026-10-01" }),
        project("c", { start: "2026-10-01", end: "2026-10-05" }),
      ],
      [
        { fromId: "a", toId: "b", derived: false },
        { fromId: "a", toId: "b", derived: true },
        { fromId: "b", toId: "c", derived: true },
        { fromId: "a", toId: "fuera", derived: false },
      ]
    );
    expect(l.links.map((k) => [k.fromId, k.toId, k.conflict, k.derived])).toEqual([
      ["a", "b", true, false],
      ["b", "c", false, true],
    ]);
  });
});

describe("paralelismo por tramo", () => {
  const equipo = [
    project("a", {
      start: "2026-08-03",
      end: "2026-10-09",
      tasks: [
        task("a1", { status: "COMPLETED", startOn: "2026-08-03", completedOn: "2026-08-12", owner: ana }),
        task("a2", { status: "IN_PROGRESS", startOn: "2026-09-14", dueOn: "2026-09-18", owner: ana }),
      ],
    }),
    project("b", {
      start: "2026-08-17",
      end: "2026-10-09",
      tasks: [
        task("b1", { status: "IN_PROGRESS", startOn: "2026-09-14", dueOn: "2026-10-09", owner: ana }),
        task("b0", { status: "COMPLETED", startOn: "2026-08-17", completedOn: "2026-08-20", owner: beto }),
      ],
    }),
    project("c", {
      status: "CANCELLED",
      start: "2026-08-17",
      end: "2026-10-09",
      tasks: [task("c1", { status: "CANCELLED", startOn: "2026-09-14", owner: beto })],
    }),
  ];

  it("cuenta ramas abiertas sin las canceladas, y el pico", () => {
    const l = layout(equipo);
    expect(l.rows.map((r) => r.open)).toEqual([1, 2, 2, 2, 2]);
    expect(l.peak).toEqual({ open: 2, bucket: 1 });
  });

  it("ramas por persona: Ana sostiene dos proyectos a la vez y Beto ya no toca ninguno", () => {
    const l = layout(equipo);
    const s4 = l.rows[3];
    expect([s4.people, s4.branchesPerPerson]).toEqual([1, 2]);
    expect(s4.busiest).toEqual({ name: "Ana", branches: 2 });
    // La tarea vencida de Ana (a2, vencía en S4) la sigue ocupando hoy.
    expect(l.rows[4].branchesPerPerson).toBe(2);
  });

  it("marcas: cerradas en su tramo, vencidas donde vencían, pendientes donde vencen", () => {
    const l = layout(equipo);
    const a = l.branches.find((b) => b.id === "a")!;
    expect(a.marks).toEqual([
      { bucket: 0, done: 1, pending: 0, overdue: 0 },
      { bucket: 3, done: 0, pending: 0, overdue: 1 },
    ]);
    expect(l.rows.map((r) => r.done)).toEqual([1, 1, 0, 0, 0]);
    // Los tres tramos terminados antes de hoy son S2, S3 y S4.
    expect(l.throughput).toBe(0.3);
  });

  it("no cuenta dos veces a una tarea padre y a sus hijas", () => {
    const l = layout([
      project("a", {
        start: "2026-08-03",
        end: "2026-10-09",
        tasks: [
          task("p", { status: "COMPLETED", completedOn: "2026-08-10" }),
          task("h", { parentId: "p", status: "COMPLETED", completedOn: "2026-08-10" }),
        ],
      }),
    ]);
    expect(l.rows[0].done).toBe(1);
  });
});

describe("buildBuckets", () => {
  it("usa los sprints que tocan la ventana", () => {
    const out = buildBuckets(
      [
        { id: "b", name: "S2", start: "2026-08-17", end: "2026-08-28" },
        { id: "a", name: "S1", start: "2026-08-03", end: "2026-08-14" },
        { id: "z", name: "S9", start: "2026-12-07", end: "2026-12-18" },
      ],
      "2026-08-10",
      "2026-09-01"
    );
    expect(out.map((b) => b.key)).toEqual(["a", "b"]);
  });

  it("sin sprints, quincenas desde el lunes anterior", () => {
    const out = buildBuckets([], "2026-09-30", "2026-10-20");
    expect(out.map((b) => [b.start, b.end])).toEqual([
      ["2026-09-28", "2026-10-11"],
      ["2026-10-12", "2026-10-25"],
    ]);
  });
});
