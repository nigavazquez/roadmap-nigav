import { describe, expect, it } from "vitest";
import {
  PROJECT_STATUS_TONE,
  ROADMAP_STATUS_TONE,
  TASK_STATUS_TONE,
  TASK_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  ROADMAP_STATUS_LABELS,
  type Tone,
} from "../../src/config/enums";

/**
 * Dos estados del mismo enum no pueden compartir tono.
 *
 * Es la regresión concreta que se arregló: PLANIFICADO y EN REVISIÓN salían los
 * dos en `info`, y SIN INICIAR compartía `neutral` con CANCELADO. El segundo par
 * era el caro, porque lo cancelado no cuenta para el avance ni para las horas y
 * se veía igual que lo que todavía no arrancó. Si alguien agrega un estado y
 * reusa un tono, esto lo frena antes de que llegue a la pantalla.
 */
function duplicados(mapa: Record<string, Tone>): string[] {
  const porTono = new Map<Tone, string[]>();
  for (const [estado, tono] of Object.entries(mapa)) {
    porTono.set(tono, [...(porTono.get(tono) ?? []), estado]);
  }
  return [...porTono.entries()]
    .filter(([, estados]) => estados.length > 1)
    .map(([tono, estados]) => `${tono}: ${estados.join(" + ")}`);
}

describe("tonos de estado", () => {
  it("ningún par de estados de tarea comparte tono", () => {
    expect(duplicados(TASK_STATUS_TONE)).toEqual([]);
  });

  it("ningún par de estados de proyecto comparte tono", () => {
    expect(duplicados(PROJECT_STATUS_TONE)).toEqual([]);
  });

  it("ningún par de estados de roadmap comparte tono", () => {
    expect(duplicados(ROADMAP_STATUS_TONE)).toEqual([]);
  });

  it("todo estado con rótulo tiene tono, y al revés", () => {
    for (const [labels, tones, nombre] of [
      [TASK_STATUS_LABELS, TASK_STATUS_TONE, "tarea"],
      [PROJECT_STATUS_LABELS, PROJECT_STATUS_TONE, "proyecto"],
      [ROADMAP_STATUS_LABELS, ROADMAP_STATUS_TONE, "roadmap"],
    ] as const) {
      expect(Object.keys(tones).sort(), nombre).toEqual(
        Object.keys(labels).sort()
      );
    }
  });

  /*
    El rojo es el recurso escaso de la pantalla: si lo gasta la prioridad —que
    en los datos reales está en ALTA el 80% de las veces— deja de servir para
    avisar que algo está mal. Por eso la prioridad se dibuja como marca ordinal
    y `danger` queda para BLOQUEADA.
  */
  it("danger sólo lo usa BLOQUEADO", () => {
    for (const mapa of [TASK_STATUS_TONE, PROJECT_STATUS_TONE]) {
      const conDanger = Object.entries(mapa)
        .filter(([, t]) => t === "danger")
        .map(([e]) => e);
      expect(conDanger).toEqual(["BLOCKED"]);
    }
  });
});
