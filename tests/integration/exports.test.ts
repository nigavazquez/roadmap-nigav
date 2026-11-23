// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { getExportDataset } from "@/modules/exports/datasets";
import { buildCsv, buildXlsx } from "@/modules/exports/format";
import { getExecutiveData } from "@/modules/exports/executive";
import { renderExecutivePdf } from "@/modules/exports/executive-pdf";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe.skipIf(!hasDb)("exports · generación (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";

  /*
    El proyecto lo crea el test. Antes daba por sentado que la base traía los
    del seed, así que vaciar la base lo hacía fallar: un test que depende de
    datos que no crea no prueba lo que dice probar.
  */
  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-exports", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-EX-${stamp}`, year: 2089, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-EXP-${stamp}` },
    });
    projectId = pr.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    if (projectId) await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    if (roadmapId) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    await c.query(`DELETE FROM "Squad" WHERE name = 'TEST-SQUAD-exports'`);
    await c.end();
    await prisma.$disconnect();
  });

  it("genera CSV de proyectos con encabezados y filas", async () => {
    const ds = await getExportDataset("projects", {});
    expect(ds.columns.length).toBeGreaterThan(0);
    const csv = buildCsv(ds);
    expect(csv).toContain("Project");
    // El proyecto que creó el test tiene que aparecer como fila.
    expect(csv).toContain(`ZZZTEST-EXP-${stamp}`);
    expect(csv.split("\r\n").length).toBeGreaterThan(1);
  });

  it("genera un archivo Excel (.xlsx) no vacío", async () => {
    const ds = await getExportDataset("tasks", {});
    const buf = await buildXlsx(ds);
    expect(buf.length).toBeGreaterThan(200);
    // Firma ZIP (xlsx es un zip): 'PK'
    expect(buf.subarray(0, 2).toString("latin1")).toBe("PK");
  });

  it("genera el informe ejecutivo en PDF", async () => {
    const data = await getExecutiveData();
    const buf = await renderExecutivePdf(data, "test");
    expect(buf.length).toBeGreaterThan(500);
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});
