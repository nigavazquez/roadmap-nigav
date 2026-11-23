import { describe, expect, it } from "vitest";
import { formatDateRange } from "@/lib/dates";

const hoy = new Date("2026-08-29T12:00:00-03:00");

describe("formatDateRange", () => {
  it("dentro del mismo mes no repite el mes", () => {
    expect(formatDateRange("2026-08-04", "2026-08-17", hoy)).toBe("4–17 Aug");
  });

  it("entre meses nombra los dos", () => {
    expect(formatDateRange("2026-07-28", "2026-08-10", hoy)).toBe("28 Jul–10 Aug");
  });

  it("otro año lleva el año", () => {
    expect(formatDateRange("2027-01-05", "2027-01-18", hoy)).toBe("5–18 Jan 2027");
  });

  it("un sprint que cruza el 31 de diciembre lleva los dos años", () => {
    expect(formatDateRange("2026-12-22", "2027-01-04", hoy)).toBe(
      "22 Dec 2026–4 Jan 2027"
    );
  });

  it("sin fechas no inventa nada", () => {
    expect(formatDateRange(null, "2026-08-17", hoy)).toBe("");
  });
});

describe("sprintOptionLabel", () => {
  it("pone las fechas al lado del nombre y marca el de hoy", async () => {
    const { sprintOptionLabel } = await import("@/lib/sprints");
    expect(
      sprintOptionLabel({
        name: "Sprint 17",
        startDate: "2026-08-24",
        endDate: "2026-09-06",
        isCurrent: true,
      }, hoy)
    ).toBe("Sprint 17 · 24 Aug–6 Sep (current)");
  });

  it("sin fechas cargadas queda sólo el nombre", async () => {
    const { sprintOptionLabel } = await import("@/lib/sprints");
    expect(
      sprintOptionLabel({ name: "Sprint 3", startDate: null, endDate: null }, hoy)
    ).toBe("Sprint 3");
  });
});
