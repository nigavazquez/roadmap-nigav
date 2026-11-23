/**
 * El grafo de dependencias y el orden que sale de él.
 *
 * Los casos son los de la planilla del Q3: tres pedidos de Plataforma colgando
 * del mismo (`W-044`, `W-045` y `W-047` esperan a `W-017`), una cadena de dos
 * en Revenue (`W-026` espera a `W-025`) y un pedido que se declara dependiente
 * de sí mismo (`W-018`), que es dato sucio real y no una hipótesis.
 */
import { describe, expect, it } from "vitest";
import {
  dependencyLayers,
  findGraphCycles,
  unblockedCounts,
} from "@/lib/graph";
import {
  blockersAhead,
  proposeRanking,
  type RankableItem,
} from "@/lib/demand-ranking";

const T0 = new Date("2026-06-18T00:00:00Z");
const pedido = (
  id: string,
  extra: Partial<RankableItem> = {}
): RankableItem => ({
  id,
  score: 4,
  hasImpact: true,
  dependsOn: [],
  blockedByOpenTribes: [],
  createdAt: T0,
  ...extra,
});

describe("grafo de dependencias", () => {
  it("tres pedidos colgando del mismo quedan en la misma capa", () => {
    const grafo = new Map([
      ["W-017", []],
      ["W-044", ["W-017"]],
      ["W-045", ["W-017"]],
      ["W-047", ["W-017"]],
    ]);
    const capas = dependencyLayers(grafo);
    expect(capas.get("W-017")).toBe(0);
    expect(capas.get("W-044")).toBe(1);
    expect(capas.get("W-045")).toBe(1);
    expect(capas.get("W-047")).toBe(1);
  });

  it("una cadena de dos suma una capa", () => {
    const capas = dependencyLayers(
      new Map([
        ["W-025", []],
        ["W-026", ["W-025"]],
      ])
    );
    expect(capas.get("W-026")).toBe(1);
  });

  it("el que bloquea a tres los cuenta a los tres", () => {
    const cuentas = unblockedCounts(
      new Map([
        ["W-017", []],
        ["W-044", ["W-017"]],
        ["W-045", ["W-017"]],
        ["W-047", ["W-017"]],
      ])
    );
    expect(cuentas.get("W-017")).toBe(3);
    expect(cuentas.get("W-044")).toBe(0);
  });

  it("cuenta también lo que desbloquea de rebote", () => {
    const cuentas = unblockedCounts(
      new Map([
        ["A", []],
        ["B", ["A"]],
        ["C", ["B"]],
      ])
    );
    expect(cuentas.get("A")).toBe(2);
    expect(cuentas.get("B")).toBe(1);
  });

  it("la auto-referencia de W-018 no cuelga ni se reporta como ciclo", () => {
    // En la hoja real, W-018 figura dependiendo de W-018.
    const grafo = new Map([["W-018", ["W-018"]]]);
    expect(findGraphCycles(grafo)).toEqual([]);
    expect(dependencyLayers(grafo).get("W-018")).toBe(0);
  });

  it("un ciclo se reporta una sola vez, con sus claves en orden", () => {
    const ciclos = findGraphCycles(
      new Map([
        ["A", ["C"]],
        ["B", ["A"]],
        ["C", ["B"]],
      ])
    );
    expect(ciclos).toHaveLength(1);
    expect(ciclos[0]).toEqual(["A", "C", "B"]);
  });

  it("una dependencia hacia afuera del grafo se ignora", () => {
    const capas = dependencyLayers(new Map([["W-104", ["Tekiio"]]]));
    expect(capas.get("W-104")).toBe(0);
  });
});

describe("orden propuesto", () => {
  it("nada queda por delante de lo que lo bloquea", () => {
    const orden = proposeRanking([
      pedido("W-044", { dependsOn: ["W-017"], score: 6 }),
      pedido("W-017", { score: 2 }),
    ]);
    const puesto = new Map(orden.map((o) => [o.id, o.rank]));
    expect(puesto.get("W-017")).toBeLessThan(puesto.get("W-044")!);
  });

  it("los sin impacto van al final, aunque tengan mejor puntaje", () => {
    const orden = proposeRanking([
      pedido("sin-impacto", { score: 6, hasImpact: false }),
      pedido("con-impacto", { score: 2 }),
    ]);
    expect(orden[0].id).toBe("con-impacto");
    expect(orden[1].reasons).toContain("No declared impact: goes last");
  });

  it("ante igual puntaje, primero el que desbloquea a otros", () => {
    const orden = proposeRanking([
      pedido("suelto"),
      pedido("W-017"),
      pedido("W-044", { dependsOn: ["W-017"] }),
      pedido("W-045", { dependsOn: ["W-017"] }),
    ]);
    const puesto = new Map(orden.map((o) => [o.id, o.rank]));
    expect(puesto.get("W-017")).toBeLessThan(puesto.get("suelto")!);
  });

  it("sin evaluar cuenta como lo más bajo, y lo dice", () => {
    const orden = proposeRanking([
      pedido("sin-evaluar", { score: null }),
      pedido("evaluado-bajo", { score: 2 }),
    ]);
    expect(orden[0].id).toBe("evaluado-bajo");
    expect(orden[1].reasons).toContain("Unrated: it has no score");
  });

  it("depender de una tribu abierta se informa, no baja el puesto", () => {
    const orden = proposeRanking([
      pedido("espera", { score: 6, blockedByOpenTribes: ["Platforms"] }),
      pedido("libre", { score: 4 }),
    ]);
    expect(orden[0].id).toBe("espera");
    expect(orden[0].reasons.join(" ")).toContain("Platforms");
  });

  it("el orden es estable entre dos corridas", () => {
    const items = [
      pedido("b", { createdAt: new Date("2026-06-20T00:00:00Z") }),
      pedido("a", { createdAt: new Date("2026-06-18T00:00:00Z") }),
    ];
    expect(proposeRanking(items).map((o) => o.id)).toEqual(["a", "b"]);
    expect(proposeRanking([...items].reverse()).map((o) => o.id)).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("aviso al reordenar a mano", () => {
  it("nombra los bloqueantes que quedarían por detrás", () => {
    const conflictos = blockersAhead(
      pedido("W-044", { dependsOn: ["W-017"] }),
      1,
      [
        { id: "W-017", rank: 1 },
        { id: "W-044", rank: 2 },
      ]
    );
    expect(conflictos).toEqual(["W-017"]);
  });

  it("no avisa cuando el bloqueante sigue adelante", () => {
    const conflictos = blockersAhead(
      pedido("W-044", { dependsOn: ["W-017"] }),
      3,
      [
        { id: "W-017", rank: 1 },
        { id: "W-044", rank: 2 },
      ]
    );
    expect(conflictos).toEqual([]);
  });
});
