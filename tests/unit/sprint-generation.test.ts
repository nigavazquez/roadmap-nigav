/**
 * Generación de sprints por calendario.
 *
 * La numeración tiene que coincidir con la que produce `sprintNumberInYear` al
 * renumerar lo que llega de Azure DevOps: si las dos vías no coincidieran, un
 * squad terminaría con dos numeraciones distintas para el mismo año.
 */
import { describe, expect, it } from "vitest";
import {
  firstSprintStart,
  generateSprintsForYear,
  sprintName,
  sprintNumberInYear,
} from "@/lib/business";

const ymd = (d: Date) => d.toISOString().slice(0, 10);

describe("firstSprintStart", () => {
  it("es el primer lunes del año", () => {
    // 2026-01-01 cae jueves, así que el primer lunes es el 5.
    expect(ymd(firstSprintStart(2026))).toBe("2026-01-05");
    // 2027-01-01 cae viernes → lunes 4.
    expect(ymd(firstSprintStart(2027))).toBe("2027-01-04");
  });

  it("si el 1 de enero es lunes, ese mismo es el arranque", () => {
    // 2024-01-01 cae lunes.
    expect(ymd(firstSprintStart(2024))).toBe("2024-01-01");
  });
});

describe("generateSprintsForYear", () => {
  it("genera la cadencia quincenal del año completo", () => {
    const s = generateSprintsForYear(2026);
    expect(s[0].number).toBe(1);
    expect(ymd(s[0].startDate)).toBe("2026-01-05");
    expect(ymd(s[1].startDate)).toBe("2026-01-19");
    // 365 días desde el 5 de enero, de a 14: 26 sprints.
    expect(s).toHaveLength(26);
  });

  it("no deja huecos ni solapamientos entre sprints", () => {
    // Es lo que permite derivar el sprint de una fecha fin sin ambigüedad.
    const s = generateSprintsForYear(2026);
    for (let i = 1; i < s.length; i++) {
      const finAnterior = s[i - 1].endDate.getTime();
      const inicioActual = s[i].startDate.getTime();
      expect(inicioActual - finAnterior).toBe(24 * 60 * 60 * 1000);
    }
  });

  it("un sprint pertenece al año en que empieza", () => {
    const s = generateSprintsForYear(2026);
    for (const x of s) expect(x.startDate.getUTCFullYear()).toBe(2026);
    // El último puede terminar en enero del año siguiente, y está bien.
    expect(s.at(-1)!.startDate.getUTCFullYear()).toBe(2026);
  });

  it("la numeración generada coincide con la que renumera lo importado", () => {
    /*
      La comprobación que importa: las dos vías tienen que dar el mismo número
      para la misma fecha de inicio. Si no, un squad con sprints de ADO y sprints
      generados tendría dos numeraciones para el mismo año.
    */
    for (const year of [2026, 2027, 2024]) {
      for (const s of generateSprintsForYear(year)) {
        expect(sprintNumberInYear(s.startDate), ymd(s.startDate)).toEqual({
          year,
          number: s.number,
        });
      }
    }
  });

  it("con ancla propia arranca donde se le diga", () => {
    // Sirve para alinear la generación a sprints que ya vinieron de ADO.
    const s = generateSprintsForYear(2026, new Date(Date.UTC(2026, 0, 12)));
    expect(ymd(s[0].startDate)).toBe("2026-01-12");
    expect(s[0].number).toBe(1);
  });

  it("el nombre sale del año y el número", () => {
    expect(sprintName(2026, 17)).toBe("Sprint 17 · 2026");
  });
});
