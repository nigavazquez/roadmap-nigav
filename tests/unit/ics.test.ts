import { describe, expect, it } from "vitest";
import { buildIcs } from "@/modules/exports/calendar-ics";

describe("buildIcs", () => {
  const ics = buildIcs(
    [
      {
        uid: "task-1@roadmap-it",
        dateYMD: "2026-09-30",
        summary: "Tarea: Relevar, clasificar",
        description: "Proyecto: IAM",
      },
    ],
    new Date("2026-07-18T12:00:00Z")
  );

  it("incluye la estructura VCALENDAR/VEVENT", () => {
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("END:VEVENT");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("genera evento de día completo con fechas correctas", () => {
    expect(ics).toContain("DTSTART;VALUE=DATE:20260930");
    expect(ics).toContain("DTEND;VALUE=DATE:20261001");
  });

  it("escapa comas en el resumen", () => {
    expect(ics).toContain("SUMMARY:Tarea: Relevar\\, clasificar");
  });
});
