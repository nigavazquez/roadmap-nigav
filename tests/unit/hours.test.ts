import { describe, expect, it } from "vitest";
import {
  capacityStatus,
  ownShare,
  suggestedHours,
  sumRoots,
  sumSubtree,
  workingHoursBetween,
  type HourNode,
} from "@/lib/business";

const task = (
  estimatedHours: number | null,
  subtasks: HourNode[] = [],
  spentHours: number | null = null,
): HourNode => ({ estimatedHours, spentHours, subtasks });

describe("sumSubtree", () => {
  it("una hoja vale sus propias horas", () => {
    expect(sumSubtree(task(8)).estimated).toBe(8);
  });

  it("un padre sin estimación propia toma la suma de las hijas", () => {
    expect(sumSubtree(task(null, [task(5), task(3)])).estimated).toBe(8);
  });

  it("un padre con estimación y sin hijas estimadas conserva la suya", () => {
    // Caso real: 7 tareas del tablero de Platform con 240 h en total.
    expect(sumSubtree(task(40, [task(null), task(null)])).estimated).toBe(40);
  });

  it("con estimación propia Y en las hijas, gana la mayor (no se suman)", () => {
    // Caso real: 3 tareas con 92 h propias contra 25 h desglosadas en hijas.
    // Sumar daría 117 h: eso es el doble conteo que la regla evita.
    expect(sumSubtree(task(92, [task(15), task(10)])).estimated).toBe(92);
  });

  it("si las hijas superan al padre, gana el desglose", () => {
    expect(sumSubtree(task(10, [task(30), task(20)])).estimated).toBe(50);
  });

  it("funciona en profundidad arbitraria", () => {
    // La app permite subtareas ilimitadas, así que la regla no puede asumir
    // dos niveles.
    const deep = task(null, [task(null, [task(null, [task(4)])])]);
    expect(sumSubtree(deep).estimated).toBe(4);
  });

  it("cuenta tareas y cuántas tienen estimación", () => {
    const t = sumSubtree(task(10, [task(5), task(null)]));
    expect(t.taskCount).toBe(3);
    expect(t.estimatedCount).toBe(2);
  });
});

describe("sumRoots", () => {
  it("suma las raíces de una fase sin contar dos veces las subtareas", () => {
    const roots = [task(40, [task(10)]), task(null, [task(8), task(2)])];
    expect(sumRoots(roots).estimated).toBe(50);
  });

  it("una fase vacía da cero, no null", () => {
    expect(sumRoots([])).toEqual({
      estimated: 0,
      spent: 0,
      taskCount: 0,
      estimatedCount: 0,
    });
  });

  it("reporta la cobertura para no mentir por omisión", () => {
    // 39 % de las tareas reales no tienen estimación: el total sin cobertura
    // se leería como si estuviera completo.
    const totals = sumRoots([task(8), task(null), task(null)]);
    expect(totals.taskCount).toBe(3);
    expect(totals.estimatedCount).toBe(1);
  });
});

describe("suggestedHours", () => {
  it("aplica el factor de productividad", () => {
    expect(suggestedHours(40, 0.65)).toBe(26);
  });

  it("redondea a un decimal", () => {
    expect(suggestedHours(7, 0.65)).toBe(4.6);
  });

  it("sin estimación cargada no sugiere nada", () => {
    expect(suggestedHours(null, 0.65)).toBeNull();
  });

  it("sin factor configurado no sugiere nada", () => {
    expect(suggestedHours(40, null)).toBeNull();
  });
});

describe("ownShare", () => {
  it("el padre aporta lo que sus hijas no desglosaron", () => {
    // El caso de 92 h propias con 25 h en hijas: en un sprint, 67 + 25 = 92.
    expect(ownShare(92, [15, 10])).toBe(67);
  });

  it("si el desglose supera al padre, el padre no aporta nada", () => {
    expect(ownShare(20, [30])).toBe(0);
  });

  it("sin hijas aporta sus propias horas", () => {
    expect(ownShare(8, [])).toBe(8);
  });

  it("sin horas propias no aporta nada, y no se inventa un número", () => {
    expect(ownShare(null, [5])).toBe(0);
    expect(ownShare(null, [])).toBe(0);
  });

  it("las hijas sin derivadas no descuentan", () => {
    expect(ownShare(10, [null, 4])).toBe(6);
  });

  it("sobre un árbol entero suma lo mismo que la fase", () => {
    // Árbol con nietas, una hija cancelada y padres de los dos lados del max.
    const tree: HourNode = task(40, [
      task(10, [task(6), task(8)]),
      task(null, [task(5), task(null)]),
      { ...task(12), cancelled: true },
      task(30, [task(4)]),
    ]);
    const derived = (n: HourNode) => sumSubtree(n).estimated;
    const shares = (n: HourNode): number => {
      const kids = n.subtasks ?? [];
      const own = n.cancelled ? 0 : ownShare(n.estimatedHours, kids.map(derived));
      return own + kids.reduce((s, k) => s + shares(k), 0);
    };
    expect(shares(tree)).toBe(sumSubtree(tree).estimated);
  });
});

describe("capacityStatus", () => {
  it("verde cuando la demanda entra holgada", () => {
    expect(capacityStatus(120, 200)?.semaphore).toBe("GREEN");
  });

  it("amarillo cuando pasa el 85 %", () => {
    expect(capacityStatus(180, 200)?.semaphore).toBe("YELLOW");
  });

  it("rojo cuando la demanda supera la capacidad", () => {
    // Caso real del Sprint 43: 999 h de demanda contra 240 h disponibles.
    const s = capacityStatus(999, 240);
    expect(s?.semaphore).toBe("RED");
    expect(s?.ratio).toBeCloseTo(4.16, 1);
  });

  it("exactamente al 100 % todavía es amarillo, no rojo", () => {
    expect(capacityStatus(200, 200)?.semaphore).toBe("YELLOW");
  });

  it("sin capacidad declarada no hay semáforo", () => {
    // Pintar verde por defecto sería afirmar que entra sin saberlo.
    expect(capacityStatus(100, null)).toBeNull();
    expect(capacityStatus(100, 0)).toBeNull();
  });
});

describe("workingHoursBetween", () => {
  const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

  it("una tarea abierta y cerrada el mismo día cuenta una jornada", () => {
    expect(workingHoursBetween(d("2026-08-19"), d("2026-08-19"))).toBe(8);
  });

  it("cuenta días hábiles, no horas de reloj", () => {
    // Miércoles a viernes: 3 jornadas.
    expect(workingHoursBetween(d("2026-08-19"), d("2026-08-21"))).toBe(24);
  });

  it("saltea el fin de semana", () => {
    // Viernes 21 a lunes 24: sólo el viernes y el lunes son hábiles.
    expect(workingHoursBetween(d("2026-08-21"), d("2026-08-24"))).toBe(16);
  });

  it("un tramo enteramente en fin de semana cuenta una jornada", () => {
    // Sábado a domingo: no hay días hábiles, pero el trabajo existió.
    expect(workingHoursBetween(d("2026-08-22"), d("2026-08-23"))).toBe(8);
  });

  it("sin una de las dos fechas no hay nada que medir", () => {
    expect(workingHoursBetween(null, d("2026-08-19"))).toBeNull();
    expect(workingHoursBetween(d("2026-08-19"), null)).toBeNull();
  });

  it("una fecha de fin anterior al inicio no se calcula", () => {
    expect(workingHoursBetween(d("2026-08-20"), d("2026-08-19"))).toBeNull();
  });
});

describe("lo cancelado no suma horas por hacer", () => {
  /*
    Salió de un proyecto real: seis de ocho tareas se delegaron a otro squad y
    la ficha seguía mostrando las 136 horas originales, mientras la capacidad
    —que sí descarta lo cancelado— contaba otra cosa. Dos números para lo mismo,
    y ninguno decía cuánto falta.
  */
  it("una tarea cancelada no aporta sus horas estimadas", () => {
    const t = sumSubtree({ estimatedHours: 40, spentHours: null, cancelled: true });
    expect(t.estimated).toBe(0);
    expect(t.taskCount).toBe(0);
    expect(t.estimatedCount).toBe(0);
  });

  it("pero sí conserva las gastadas: ese tiempo se gastó igual", () => {
    const t = sumSubtree({ estimatedHours: 40, spentHours: 12, cancelled: true });
    expect(t.estimated).toBe(0);
    expect(t.spent).toBe(12);
  });

  it("en un proyecto, sólo queda lo que falta hacer", () => {
    const total = sumRoots([
      { estimatedHours: 8, spentHours: null },
      { estimatedHours: 8, spentHours: null },
      { estimatedHours: 40, spentHours: null, cancelled: true },
      { estimatedHours: 80, spentHours: null, cancelled: true },
    ]);
    // 136 h originales; quedan 16 por hacer.
    expect(total.estimated).toBe(16);
    expect(total.taskCount).toBe(2);
  });

  it("una subtarea cancelada no infla a su padre", () => {
    const t = sumSubtree({
      estimatedHours: null,
      spentHours: null,
      subtasks: [
        { estimatedHours: 5, spentHours: null },
        { estimatedHours: 15, spentHours: null, cancelled: true },
      ],
    });
    expect(t.estimated).toBe(5);
  });
});
