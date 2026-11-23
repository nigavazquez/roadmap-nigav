import { describe, expect, it } from "vitest";
import {
  commitPeriodCode,
  commitPeriodLabel,
  commitPeriodOptions,
  parseCommitPeriod,
  periodRange,
} from "@/lib/business";

describe("período de compromiso", () => {
  it("lee un trimestre y le da el mismo rango que a un roadmap de Q4", () => {
    const p = parseCommitPeriod("2026-Q4");
    const r = periodRange(2026, "Q4", "QUARTER");
    expect(p).toEqual({ kind: "QUARTER", start: r.startDate, end: r.endDate });
  });

  it("acepta minúsculas y espacios alrededor", () => {
    expect(parseCommitPeriod(" 2027-q1 ")?.kind).toBe("QUARTER");
  });

  it.each(["2026-Q5", "2026Q4", "Q4 2026", "26-Q4", "1999-Q1", "2101-Q1", ""])(
    "rechaza %j",
    (texto) => {
      expect(parseCommitPeriod(texto)).toBeNull();
    }
  );

  it("vuelve a la forma de texto y a la etiqueta desde lo guardado", () => {
    const p = parseCommitPeriod("2027-Q1")!;
    expect(commitPeriodCode(p.kind, p.start)).toBe("2027-Q1");
    expect(commitPeriodLabel(p.kind, p.start)).toBe("Q1 2027");
  });

  it("ofrece del año anterior al actual hasta dos adelante, en orden", () => {
    const opts = commitPeriodOptions(new Date("2026-10-22T12:00:00-03:00"));
    expect(opts).toHaveLength(16);
    expect(opts[0]).toEqual({ value: "2025-Q1", label: "Q1 2025" });
    expect(opts.at(-1)).toEqual({ value: "2028-Q4", label: "Q4 2028" });
  });

  it("conserva un período guardado que quedó fuera del rango", () => {
    const opts = commitPeriodOptions(
      new Date("2026-10-22T12:00:00-03:00"),
      "2023-Q2"
    );
    expect(opts).toHaveLength(17);
    expect(opts[0].value).toBe("2023-Q2");
  });

  it("no duplica una opción que llega en minúsculas desde la URL", () => {
    const opts = commitPeriodOptions(
      new Date("2026-10-22T12:00:00-03:00"),
      "2026-q4"
    );
    expect(opts).toHaveLength(16);
  });

  it("el año actual se lee en horario argentino", () => {
    // 31/12 a las 22 en Argentina ya es 1/1 en UTC.
    const opts = commitPeriodOptions(new Date("2026-12-31T22:00:00-03:00"));
    expect(opts[0].value).toBe("2025-Q1");
  });
});
