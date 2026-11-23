import { describe, expect, it } from "vitest";
import { buildCsv, buildXlsx } from "@/modules/exports/format";
import type { ExportDataset } from "@/modules/exports/datasets";

const ds: ExportDataset = {
  filename: "tareas",
  sheet: "Tareas",
  columns: [
    { header: "Tarea", key: "titulo" },
    { header: "Horas", key: "horas" },
  ],
  rows: [
    { titulo: "Migración de la señal", horas: 12 },
    // Coma, comilla y salto de línea: los tres casos que rompen un CSV mal escapado.
    { titulo: 'Revisar "el pico", y el resto\nen la segunda línea', horas: 3 },
  ],
};

describe("buildCsv", () => {
  it("escapa comas, comillas y saltos de línea", () => {
    const csv = buildCsv(ds);
    const [bom, cabecera] = [csv[0], csv.split("\r\n")[0]];
    expect(bom).toBe("﻿"); // Sin BOM, Excel se come los acentos.
    expect(cabecera).toBe("﻿Tarea,Horas");
    expect(csv).toContain('"Revisar ""el pico"", y el resto\nen la segunda línea"');
  });

  it("una celda vacía no corre las columnas", () => {
    const csv = buildCsv({ ...ds, rows: [{ titulo: "Sola" }] });
    expect(csv.split("\r\n")[1]).toBe("Sola,");
  });
});

describe("buildXlsx", () => {
  it("genera un archivo con la firma de un zip de Office", async () => {
    // Vale como prueba de humo de exceljs y de sus dependencias: un cambio en
    // ellas que rompa la escritura se ve acá y no en la descarga de alguien.
    const buf = await buildXlsx(ds);
    expect(buf.byteLength).toBeGreaterThan(1000);
    expect(buf.subarray(0, 2).toString("latin1")).toBe("PK");
  });
});
