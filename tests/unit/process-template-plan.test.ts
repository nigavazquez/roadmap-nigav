import { describe, expect, it } from "vitest";
import {
  addDays,
  expandTemplate,
  scheduleForward,
  type PlannedItem,
} from "@/modules/process-templates/plan";
import type { TemplateNodeInput } from "@/modules/process-templates/validation";

const fase = (key: string): TemplateNodeInput => ({
  key,
  kind: "PHASE",
  parentKey: null,
  name: key,
});

const tarea = (
  key: string,
  parentKey: string,
  extra: Partial<TemplateNodeInput> = {}
): TemplateNodeInput => ({
  key,
  kind: "TASK",
  parentKey,
  name: key,
  ...extra,
});

const ids = (items: PlannedItem[]) => items.map((i) => i.id);
const plan = (nodes: TemplateNodeInput[], destinations: string[] = []) =>
  expandTemplate({ nodes, destinations });

describe("expandTemplate: sin destinos", () => {
  it("copia el árbol tal cual cuando el proyecto no declara destinos", () => {
    const items = plan([
      fase("f"),
      tarea("a", "f", { durationDays: 14 }),
      tarea("b", "f", { durationDays: 3, dependsOn: ["a"] }),
    ]);
    expect(ids(items)).toEqual(["f", "a", "b"]);
    expect(items.every((i) => i.destination === null)).toBe(true);
  });

  it("no ramifica una etapa por destino si el proyecto no tiene destinos", () => {
    const items = plan([
      fase("f"),
      tarea("eta", "f", {
        perDestination: true,
        durationDays: 40,
        destinations: [{ destination: "ARG", applies: true, durationDays: 75 }],
      }),
    ]);
    expect(ids(items)).toEqual(["f", "eta"]);
    expect(items[1].durationDays).toBe(40);
    expect(items[1].isContainer).toBe(false);
  });
});

describe("expandTemplate: ramificación", () => {
  it("abre una rama por destino, cada una con su duración", () => {
    const items = plan(
      [
        fase("log"),
        tarea("eta", "log", {
          perDestination: true,
          destinations: [
            { destination: "ARG", applies: true, durationDays: 75 },
            { destination: "MEX", applies: true, durationDays: 55 },
            { destination: "COL", applies: true, durationDays: 66 },
          ],
        }),
      ],
      ["ARG", "MEX", "COL"]
    );
    expect(ids(items)).toEqual([
      "log",
      "eta",
      "eta@ARG",
      "eta@MEX",
      "eta@COL",
    ]);
    const duraciones = Object.fromEntries(
      items.filter((i) => i.destination).map((i) => [i.destination, i.durationDays])
    );
    expect(duraciones).toEqual({ ARG: 75, MEX: 55, COL: 66 });
    expect(items.find((i) => i.id === "eta")!.isContainer).toBe(true);
  });

  it("omite la rama del destino donde la etapa no aplica", () => {
    // El ensayo CB aplica a Argentina y no a México ni Colombia.
    const items = plan(
      [
        fase("eng"),
        tarea("cb", "eng", {
          perDestination: true,
          destinations: [
            { destination: "ARG", applies: true, durationDays: 30 },
            { destination: "MEX", applies: false },
            { destination: "COL", applies: false },
          ],
        }),
      ],
      ["ARG", "MEX", "COL"]
    );
    expect(ids(items)).toEqual(["eng", "cb", "cb@ARG"]);
  });

  it("no crea la etapa cuando no aplica a ningún destino del proyecto", () => {
    const items = plan(
      [
        fase("eng"),
        tarea("cb", "eng", {
          perDestination: true,
          destinations: [
            { destination: "MEX", applies: false },
            { destination: "COL", applies: false },
          ],
        }),
      ],
      ["MEX", "COL"]
    );
    expect(ids(items)).toEqual(["eng"]);
  });

  it("un destino no declarado aplica con la duración general", () => {
    const items = plan(
      [
        fase("f"),
        tarea("t", "f", {
          perDestination: true,
          durationDays: 10,
          destinations: [{ destination: "MEX", applies: false }],
        }),
      ],
      ["ARG", "MEX"]
    );
    expect(ids(items)).toEqual(["f", "t", "t@ARG"]);
    expect(items.find((i) => i.id === "t@ARG")!.durationDays).toBe(10);
  });
});

describe("expandTemplate: dependencias entre ramas", () => {
  it("encadena rama contra rama del mismo destino", () => {
    const items = plan(
      [
        fase("f"),
        tarea("cert", "f", { perDestination: true, durationDays: 30 }),
        tarea("rts", "f", {
          perDestination: true,
          durationDays: 1,
          dependsOn: ["cert"],
        }),
      ],
      ["ARG", "MEX"]
    );
    const argRts = items.find((i) => i.id === "rts@ARG")!;
    const mexRts = items.find((i) => i.id === "rts@MEX")!;
    expect(argRts.dependsOn).toEqual(["cert@ARG"]);
    expect(mexRts.dependsOn).toEqual(["cert@MEX"]);
  });

  it("una rama depende de una tarea común directamente", () => {
    const items = plan(
      [
        fase("f"),
        tarea("eop", "f", { durationDays: 50 }),
        tarea("eta", "f", {
          perDestination: true,
          durationDays: 40,
          dependsOn: ["eop"],
        }),
      ],
      ["ARG", "MEX"]
    );
    expect(items.find((i) => i.id === "eta@ARG")!.dependsOn).toEqual(["eop"]);
  });

  it("el contenedor no declara dependencias propias", () => {
    // Las precedencias reales las llevan las ramas. Repetirlas en el contenedor
    // no agrega información y sí agrega ruido: como cada destino dura distinto,
    // el contenedor de una etapa termina después de que arranca el de la
    // siguiente, y el Gantt dibujaría esa flecha como un conflicto inexistente.
    const items = plan(
      [
        fase("f"),
        tarea("eta", "f", { perDestination: true, durationDays: 30 }),
        tarea("rts", "f", {
          perDestination: true,
          durationDays: 1,
          dependsOn: ["eta"],
        }),
      ],
      ["ARG", "MEX"]
    );
    const contenedor = items.find((i) => i.id === "rts")!;
    expect(contenedor.isContainer).toBe(true);
    expect(contenedor.dependsOn).toEqual([]);
    // Pero las ramas sí las llevan.
    expect(items.find((i) => i.id === "rts@ARG")!.dependsOn).toEqual(["eta@ARG"]);
  });

  it("una tarea común depende del contenedor, o sea de todas las ramas", () => {
    const items = plan(
      [
        fase("f"),
        tarea("cert", "f", { perDestination: true, durationDays: 30 }),
        tarea("cierre", "f", { durationDays: 1, dependsOn: ["cert"] }),
      ],
      ["ARG", "MEX"]
    );
    expect(items.find((i) => i.id === "cierre")!.dependsOn).toEqual(["cert"]);
  });
});

describe("scheduleForward", () => {
  const span = (nodes: TemplateNodeInput[], dest: string[] = []) => {
    const items = plan(nodes, dest);
    return { items, s: scheduleForward(items) };
  };

  it("encadena por dependencias", () => {
    const { s } = span([
      fase("f"),
      tarea("a", "f", { durationDays: 14 }),
      tarea("b", "f", { durationDays: 3, dependsOn: ["a"] }),
    ]);
    expect(s.get("a")).toEqual({ start: 0, end: 14 });
    expect(s.get("b")).toEqual({ start: 14, end: 17 });
  });

  it("dos tareas con la misma predecesora arrancan el mismo día", () => {
    const { s } = span([
      fase("f"),
      tarea("a", "f", { durationDays: 14 }),
      tarea("b", "f", { durationDays: 3, dependsOn: ["a"] }),
      tarea("c", "f", { durationDays: 7, dependsOn: ["a"] }),
    ]);
    expect(s.get("b")!.start).toBe(14);
    expect(s.get("c")!.start).toBe(14);
    expect(s.get("b")!.end).toBe(17);
    expect(s.get("c")!.end).toBe(21);
  });

  it("la fase envuelve a sus tareas", () => {
    const { s } = span([
      fase("f"),
      tarea("a", "f", { durationDays: 14 }),
      tarea("b", "f", { durationDays: 3, dependsOn: ["a"] }),
    ]);
    expect(s.get("f")).toEqual({ start: 0, end: 17 });
  });

  it("el contenedor va de la primera rama a la última", () => {
    const { s } = span(
      [
        fase("f"),
        tarea("eta", "f", {
          perDestination: true,
          destinations: [
            { destination: "ARG", applies: true, durationDays: 75 },
            { destination: "MEX", applies: true, durationDays: 55 },
          ],
        }),
      ],
      ["ARG", "MEX"]
    );
    expect(s.get("eta@ARG")).toEqual({ start: 0, end: 75 });
    expect(s.get("eta@MEX")).toEqual({ start: 0, end: 55 });
    expect(s.get("eta")).toEqual({ start: 0, end: 75 });
  });

  it("una tarea común después de una ramificada espera a la rama más lenta", () => {
    const { s } = span(
      [
        fase("f"),
        tarea("cert", "f", {
          perDestination: true,
          destinations: [
            { destination: "ARG", applies: true, durationDays: 30 },
            { destination: "MEX", applies: true, durationDays: 45 },
          ],
        }),
        tarea("cierre", "f", { durationDays: 1, dependsOn: ["cert"] }),
      ],
      ["ARG", "MEX"]
    );
    expect(s.get("cierre")).toEqual({ start: 45, end: 46 });
  });
});

describe("el caso real: MINI HPW y BPM a tres destinos", () => {
  // Del seguimiento real: el tronco es común hasta el fin de producción y
  // sólo se bifurcan certificación, tránsito y salida a la venta. Qué se
  // bifurca depende del producto.
  const tronco: TemplateNodeInput[] = [
    fase("sc"),
    tarea("eop", "sc", { durationDays: 50 }),
    fase("log"),
  ];

  const transito = (parent: string): TemplateNodeInput =>
    tarea("eta", parent, {
      perDestination: true,
      dependsOn: ["eop"],
      destinations: [
        { destination: "ARG", applies: true, durationDays: 75 },
        { destination: "MEX", applies: true, durationDays: 55 },
        { destination: "COL", applies: true, durationDays: 66 },
      ],
    });

  const rts = (parent: string): TemplateNodeInput =>
    tarea("rts", parent, {
      perDestination: true,
      durationDays: 1,
      dependsOn: ["eta"],
    });

  it("MINI HPW: el ensayo CB abre sólo en ARG y la muestra sólo en MEX", () => {
    const items = plan(
      [
        ...tronco,
        tarea("cb", "log", {
          perDestination: true,
          destinations: [
            { destination: "ARG", applies: true, durationDays: 30 },
            { destination: "MEX", applies: false },
            { destination: "COL", applies: false },
          ],
        }),
        tarea("muestraMex", "log", {
          perDestination: true,
          destinations: [
            { destination: "ARG", applies: false },
            { destination: "MEX", applies: true, durationDays: 10 },
            { destination: "COL", applies: false },
          ],
        }),
        transito("log"),
        rts("log"),
      ],
      ["ARG", "MEX", "COL"]
    );

    expect(ids(items).filter((i) => i.startsWith("cb"))).toEqual([
      "cb",
      "cb@ARG",
    ]);
    expect(ids(items).filter((i) => i.startsWith("muestraMex"))).toEqual([
      "muestraMex",
      "muestraMex@MEX",
    ]);
  });

  it("MINI HPW: tres fechas de salida distintas, una por destino", () => {
    const items = plan([...tronco, transito("log"), rts("log")], [
      "ARG",
      "MEX",
      "COL",
    ]);
    const s = scheduleForward(items);

    // Producción termina el día 50 y de ahí sale cada tránsito.
    expect(s.get("eop")!.end).toBe(50);
    expect(s.get("eta@ARG")).toEqual({ start: 50, end: 125 });
    expect(s.get("eta@MEX")).toEqual({ start: 50, end: 105 });
    expect(s.get("eta@COL")).toEqual({ start: 50, end: 116 });

    // Y cada RTS espera al tránsito de su propio país, no al más lento.
    expect(s.get("rts@ARG")!.end).toBe(126);
    expect(s.get("rts@MEX")!.end).toBe(106);
    expect(s.get("rts@COL")!.end).toBe(117);
  });

  it("BPM: a los mismos tres destinos ramifica sólo tránsito y RTS", () => {
    const items = plan([...tronco, transito("log"), rts("log")], [
      "ARG",
      "MEX",
      "COL",
    ]);
    const ramificadas = new Set(
      items.filter((i) => i.destination).map((i) => i.sourceKey)
    );
    expect(ramificadas).toEqual(new Set(["eta", "rts"]));
    expect(items.find((i) => i.id === "eop")!.destination).toBeNull();
  });
});

describe("addDays", () => {
  it("suma días corridos", () => {
    expect(addDays(new Date("2026-09-21T00:00:00Z"), 14).toISOString()).toContain(
      "2026-10-05"
    );
  });

  it("cruza fin de mes y año sin saltarse nada", () => {
    expect(addDays(new Date("2026-12-23T00:00:00Z"), 14).toISOString()).toContain(
      "2027-01-06"
    );
  });
});
