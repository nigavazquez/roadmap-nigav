import { describe, expect, it } from "vitest";
import {
  averageProgress,
  computeRiskLevel,
  getDueStatus,
  sprintForDate,
  progressFromChildren,
  subtaskSummary,
} from "@/lib/business";

describe("computeRiskLevel", () => {
  it("clasifica riesgo bajo cuando ambos factores son bajos", () => {
    expect(computeRiskLevel("LOW", "LOW")).toBe("LOW");
  });

  it("clasifica riesgo medio (score 3-5)", () => {
    expect(computeRiskLevel("LOW", "HIGH")).toBe("MEDIUM"); // 1*3=3
    expect(computeRiskLevel("MEDIUM", "MEDIUM")).toBe("MEDIUM"); // 2*2=4
  });

  it("clasifica riesgo alto (score 6-11)", () => {
    expect(computeRiskLevel("MEDIUM", "HIGH")).toBe("HIGH"); // 2*3=6
    expect(computeRiskLevel("HIGH", "HIGH")).toBe("HIGH"); // 3*3=9
  });

  it("clasifica riesgo crítico (score >= 12)", () => {
    expect(computeRiskLevel("HIGH", "VERY_HIGH")).toBe("CRITICAL"); // 3*4=12
    expect(computeRiskLevel("VERY_HIGH", "VERY_HIGH")).toBe("CRITICAL"); // 16
  });
});

describe("getDueStatus", () => {
  const now = new Date("2026-07-17T12:00:00Z");

  it("devuelve null si no hay fecha o si está completada", () => {
    expect(getDueStatus(null, false, now)).toBeNull();
    expect(getDueStatus("2026-07-10", true, now)).toBeNull();
  });

  it("marca como vencida una fecha pasada no completada", () => {
    expect(getDueStatus("2026-07-10", false, now)).toBe("overdue");
  });

  it("marca próxima a vencer dentro de 5 días", () => {
    expect(getDueStatus("2026-07-20", false, now)).toBe("due_soon");
    expect(getDueStatus("2026-07-17", false, now)).toBe("due_soon"); // vence hoy
  });

  it("marca on_track con más de 5 días de margen", () => {
    expect(getDueStatus("2026-08-30", false, now)).toBe("on_track");
  });
});

describe("averageProgress", () => {
  it("devuelve 0 sin hijos", () => {
    expect(averageProgress([])).toBe(0);
  });

  it("promedia y redondea el avance de los hijos", () => {
    expect(
      averageProgress([{ progress: 100 }, { progress: 50 }, { progress: 0 }])
    ).toBe(50);
    expect(averageProgress([{ progress: 100 }, { progress: 0 }])).toBe(50);
  });
});

describe("sprintForDate", () => {
  // Rangos reales del tablero: sprints de dos semanas, lunes a viernes.
  const sprints = [
    { id: "s16", startDate: new Date("2026-08-03T00:00:00-03:00"), endDate: new Date("2026-08-14T00:00:00-03:00") },
    { id: "s17", startDate: new Date("2026-08-17T00:00:00-03:00"), endDate: new Date("2026-08-28T00:00:00-03:00") },
    { id: "s18", startDate: new Date("2026-08-31T00:00:00-03:00"), endDate: new Date("2026-09-11T00:00:00-03:00") },
  ];

  it("ubica la fecha fin en el sprint que la contiene", () => {
    expect(sprintForDate(new Date("2026-08-20T00:00:00-03:00"), sprints)).toBe("s17");
  });

  it("incluye el primer y el último día del sprint", () => {
    expect(sprintForDate(new Date("2026-08-17T00:00:00-03:00"), sprints)).toBe("s17");
    expect(sprintForDate(new Date("2026-08-28T00:00:00-03:00"), sprints)).toBe("s17");
  });

  it("devuelve null en el hueco entre dos sprints", () => {
    // 29 y 30 de agosto: fin de semana entre el 17 y el 18.
    expect(sprintForDate(new Date("2026-08-29T00:00:00-03:00"), sprints)).toBeNull();
  });

  it("sin fecha fin no hay sprint: es backlog, no un sprint al azar", () => {
    expect(sprintForDate(null, sprints)).toBeNull();
    expect(sprintForDate(undefined, sprints)).toBeNull();
  });

  it("devuelve null si la fecha cae fuera de todos los sprints cargados", () => {
    expect(sprintForDate(new Date("2026-12-01T00:00:00-03:00"), sprints)).toBeNull();
  });

  it("no se corre un día por la zona horaria", () => {
    // Guardado como medianoche AR, que en UTC es el día anterior a las 21:00.
    // Comparando por instante UTC, este 31/08 caería en el sprint 17.
    expect(sprintForDate(new Date("2026-08-31T00:00:00-03:00"), sprints)).toBe("s18");
  });

  it("sin sprints cargados no revienta", () => {
    expect(sprintForDate(new Date("2026-08-20T00:00:00-03:00"), [])).toBeNull();
  });
});

describe("subtaskSummary · la barra de la tarjeta del tablero", () => {
  const s = (...estados: string[]) => estados.map((status) => ({ status }));

  it("cuenta cumplidas sobre el total que cuenta", () => {
    expect(subtaskSummary(s("COMPLETED", "IN_PROGRESS", "NOT_STARTED"))).toEqual({
      done: 1,
      total: 3,
      percent: 33,
    });
  });

  it("las canceladas salen de los dos lados de la fracción", () => {
    // Una subtarea cancelada no es trabajo cumplido ni pendiente.
    expect(subtaskSummary(s("COMPLETED", "CANCELLED", "NOT_STARTED"))).toEqual({
      done: 1,
      total: 2,
      percent: 50,
    });
  });

  it("sin subtareas no hay barra", () => {
    // En una hoja el avance es binario y ya lo dice la columna del tablero.
    expect(subtaskSummary([])).toBeNull();
  });

  it("si están todas canceladas tampoco hay barra", () => {
    expect(subtaskSummary(s("CANCELLED", "CANCELLED"))).toBeNull();
  });

  it("todas cumplidas es 100%", () => {
    expect(subtaskSummary(s("COMPLETED", "COMPLETED"))).toEqual({
      done: 2,
      total: 2,
      percent: 100,
    });
  });

  it("ninguna cumplida es 0%, que no es lo mismo que no tener barra", () => {
    expect(subtaskSummary(s("NOT_STARTED", "IN_PROGRESS"))).toEqual({
      done: 0,
      total: 2,
      percent: 0,
    });
  });

  it("el porcentaje coincide siempre con progressFromChildren", () => {
    // Es la garantía de que la tarjeta no puede mostrar un número distinto del
    // que la base guarda en `derivedProgress`.
    const casos = [
      s("COMPLETED"),
      s("NOT_STARTED"),
      s("COMPLETED", "NOT_STARTED"),
      s("COMPLETED", "CANCELLED", "IN_PROGRESS"),
      s("COMPLETED", "COMPLETED", "COMPLETED"),
      s("IN_REVIEW", "BLOCKED", "COMPLETED", "CANCELLED"),
    ];
    for (const caso of casos) {
      const resumen = subtaskSummary(caso);
      expect(resumen!.percent, JSON.stringify(caso)).toBe(
        progressFromChildren(caso)
      );
    }
  });
});
