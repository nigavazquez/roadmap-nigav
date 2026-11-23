import { describe, expect, it } from "vitest";
import { factorFormSchema } from "@/modules/estimation/schema";
import { suggestedHours } from "@/lib/business";

/**
 * Los factores de productividad multiplican **todas** las estimaciones
 * sugeridas del área: un valor mal cargado no rompe una pantalla, corre la
 * planificación de un trimestre. Por eso los bordes son parte de la regla y no
 * una validación de formulario cualquiera.
 */
describe("factorFormSchema", () => {
  it("acepta un factor razonable y limpia las observaciones vacías", () => {
    const r = factorFormSchema.safeParse({ id: "f1", factor: "0.6", notes: "" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.factor).toBe(0.6);
      expect(r.data.notes).toBeUndefined();
    }
  });

  it("rechaza lo que no es creíble por abajo", () => {
    // Menos de 0,1 sería tardar una décima parte: no es una estimación, es un
    // error de tipeo con consecuencias en la capacidad del trimestre.
    expect(factorFormSchema.safeParse({ id: "f1", factor: "0.05" }).success).toBe(false);
  });

  it("rechaza lo que no es creíble por arriba", () => {
    // Más de 2 significaría que la herramienta hace tardar el doble.
    expect(factorFormSchema.safeParse({ id: "f1", factor: "2.5" }).success).toBe(false);
  });

  it("un factor que no es número no pasa", () => {
    expect(factorFormSchema.safeParse({ id: "f1", factor: "rápido" }).success).toBe(false);
  });

  it("sin id no se puede saber qué factor se está tocando", () => {
    expect(factorFormSchema.safeParse({ id: "", factor: "1" }).success).toBe(false);
  });
});

describe("suggestedHours", () => {
  it("aplica el factor y redondea a un decimal", () => {
    expect(suggestedHours(10, 0.65)).toBe(6.5);
    expect(suggestedHours(7, 0.33)).toBe(2.3);
  });

  it("sin estimación no inventa un número", () => {
    // Una capacidad calculada sobre datos inventados es peor que una capacidad
    // incompleta y declarada como tal.
    expect(suggestedHours(null, 0.6)).toBeNull();
    expect(suggestedHours(10, null)).toBeNull();
    expect(suggestedHours(undefined, undefined)).toBeNull();
  });

  it("cero horas es un dato, no la ausencia de uno", () => {
    expect(suggestedHours(0, 0.6)).toBe(0);
  });
});
