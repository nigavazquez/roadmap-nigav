/**
 * Períodos de un roadmap.
 *
 * Las fechas se calculan y no se escriben. El motivo es un bug real: en
 * producción hubo un roadmap declarado "Q3 2026" que arrancaba el 1 de junio, y
 * otro que terminaba el 1 de octubre. Nada lo impedía porque el único control era
 * que el fin fuera posterior al inicio.
 */
import { describe, expect, it } from "vitest";
import {
  periodLabel,
  periodRange,
  rangesOverlap,
  validAnchors,
} from "@/lib/business";

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const r = (y: number, q: string, t?: "QUARTER" | "HALF" | "YEAR") => {
  const x = periodRange(y, q, t);
  return `${ymd(x.startDate)} → ${ymd(x.endDate)}`;
};

describe("períodos trimestrales", () => {
  it("cada trimestre cubre sus tres meses", () => {
    expect(r(2026, "Q1")).toBe("2026-01-01 → 2026-03-31");
    expect(r(2026, "Q2")).toBe("2026-04-01 → 2026-06-30");
    expect(r(2026, "Q3")).toBe("2026-07-01 → 2026-09-30");
    expect(r(2026, "Q4")).toBe("2026-10-01 → 2026-12-31");
  });

  it("el que estaba mal en producción ahora sale bien", () => {
    // Era 01/06 → 30/09 declarado como Q3.
    expect(r(2026, "Q3")).toBe("2026-07-01 → 2026-09-30");
  });

  it("contempla el año bisiesto", () => {
    expect(r(2028, "Q1")).toBe("2028-01-01 → 2028-03-31");
    expect(ymd(periodRange(2028, "Q1").endDate)).not.toBe("2028-04-01");
  });
});

describe("semestres y años", () => {
  it("el primer semestre son seis meses", () => {
    expect(r(2026, "Q1", "HALF")).toBe("2026-01-01 → 2026-06-30");
  });

  it("el segundo semestre arranca en Q3", () => {
    expect(r(2026, "Q3", "HALF")).toBe("2026-07-01 → 2026-12-31");
  });

  it("el año va de enero a diciembre", () => {
    expect(r(2026, "Q1", "YEAR")).toBe("2026-01-01 → 2026-12-31");
  });
});

describe("anclas válidas", () => {
  it("un trimestre puede empezar en cualquiera", () => {
    expect(validAnchors("QUARTER")).toEqual(["Q1", "Q2", "Q3", "Q4"]);
  });
  it("un semestre sólo en Q1 o Q3", () => {
    expect(validAnchors("HALF")).toEqual(["Q1", "Q3"]);
  });
  it("un año sólo en Q1", () => {
    expect(validAnchors("YEAR")).toEqual(["Q1"]);
  });
});

describe("solapamiento", () => {
  it("dos trimestres consecutivos no comparten ningún día", () => {
    /*
      Si el fin fuera el primero del período siguiente, compartirían un día y la
      búsqueda del roadmap vigente encontraría dos.
    */
    expect(rangesOverlap(periodRange(2026, "Q3"), periodRange(2026, "Q4"))).toBe(
      false
    );
  });

  it("un trimestre está contenido en su semestre", () => {
    expect(
      rangesOverlap(periodRange(2026, "Q4"), periodRange(2026, "Q3", "HALF"))
    ).toBe(true);
  });

  it("el año se solapa con todos sus trimestres", () => {
    for (const q of ["Q1", "Q2", "Q3", "Q4"]) {
      expect(
        rangesOverlap(periodRange(2026, q), periodRange(2026, "Q1", "YEAR")),
        q
      ).toBe(true);
    }
  });

  it("períodos de años distintos no se tocan", () => {
    expect(rangesOverlap(periodRange(2026, "Q4"), periodRange(2027, "Q1"))).toBe(
      false
    );
  });
});

describe("etiqueta", () => {
  it("nombra cada granularidad como se dice", () => {
    expect(periodLabel(2026, "Q3")).toBe("Q3 2026");
    expect(periodLabel(2026, "Q1", "HALF")).toBe("1er semestre 2026");
    expect(periodLabel(2026, "Q3", "HALF")).toBe("2do semestre 2026");
    expect(periodLabel(2026, "Q1", "YEAR")).toBe("Year 2026");
  });
});
