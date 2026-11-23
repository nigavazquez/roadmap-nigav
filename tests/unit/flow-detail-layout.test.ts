/**
 * Dónde cae cada nodo del grafo de detalle: columnas por ola, zonas por fase,
 * sin superposiciones, y una ola cargada repartida en sub-columnas.
 */
import { describe, expect, it } from "vitest";
import { buildProjectMap, type MapTaskInput } from "@/modules/flow/map";
import { layoutDetail, NODE_H, NODE_W } from "@/modules/flow/detail-layout";

const NOW = Date.parse("2026-09-28T15:00:00Z");
const task = (id: string, extra: Partial<MapTaskInput> = {}): MapTaskInput => ({
  id,
  code: id.toUpperCase(),
  title: id,
  status: "NOT_STARTED",
  phaseId: null,
  parentId: null,
  owner: null,
  agentNotes: 0,
  lastTrace: NOW,
  dueOn: null,
  ...extra,
});
const phases = [
  { id: "f1", name: "Discovery", order: 1 },
  { id: "f2", name: "Build", order: 2 },
];

const overlaps = (pos: Record<string, { x: number; y: number }>) => {
  const ps = Object.values(pos);
  let n = 0;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++)
      if (Math.abs(ps[i].x - ps[j].x) < NODE_W && Math.abs(ps[i].y - ps[j].y) < NODE_H) n++;
  return n;
};

describe("layoutDetail", () => {
  it("la sucesora va a la derecha, cada fase en su zona", () => {
    const m = buildProjectMap({
      tasks: [task("a", { phaseId: "f1" }), task("b", { phaseId: "f2" }), task("c", { phaseId: "f2" })],
      phases,
      relations: [
        { fromId: "a", toId: "b" },
        { fromId: "b", toId: "c" },
      ],
      now: NOW,
    });
    const l = layoutDetail(m);
    expect(l.pos.b.x).toBeGreaterThan(l.pos.a.x);
    expect(l.pos.c.x).toBeGreaterThan(l.pos.b.x);
    const [discovery, build] = l.bands;
    expect(l.pos.a.y).toBeGreaterThanOrEqual(discovery.y);
    expect(l.pos.a.y + NODE_H).toBeLessThanOrEqual(discovery.y + discovery.h);
    expect(l.pos.b.y).toBeGreaterThanOrEqual(build.y);
    expect([build.done, build.total]).toEqual([0, 2]);
    expect(overlaps(l.pos)).toBe(0);
  });

  it("una ola con muchas tareas se abre en sub-columnas en vez de apilarse", () => {
    const m = buildProjectMap({
      tasks: Array.from({ length: 18 }, (_, i) => task(`t${i}`, { phaseId: "f1" })),
      phases,
      relations: [],
      now: NOW,
    });
    const l = layoutDetail(m);
    expect(new Set(Object.values(l.pos).map((p) => p.x)).size).toBe(4);
    expect(l.bands).toHaveLength(1);
    expect(overlaps(l.pos)).toBe(0);
  });

  it("ordena por las predecesoras para no cruzar flechas", () => {
    // arriba → x, abajo → y; "x" y "y" en orden alfabético quedarían al revés de sus predecesoras.
    const m = buildProjectMap({
      tasks: [task("arriba"), task("abajo"), task("y"), task("x")],
      phases: [],
      relations: [
        { fromId: "arriba", toId: "x" },
        { fromId: "abajo", toId: "y" },
      ],
      now: NOW,
    });
    const l = layoutDetail(m);
    // Las sucesoras siguen el orden de sus predecesoras, sea cual sea.
    expect(l.pos.x.y < l.pos.y.y).toBe(l.pos.arriba.y < l.pos.abajo.y);
  });
});
