// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import {
  createRoadmap,
  deleteRoadmap,
  updateRoadmap,
} from "@/modules/roadmaps/service";
import { getRoadmap, listRoadmaps } from "@/modules/roadmaps/queries";

const hasDb = Boolean(process.env.DATABASE_URL);
const name = `ZZZTEST-${Date.now()}`;
let squadId = "";

const baseInput = {
  name,
  year: 2099,
  quarter: "Q1",
      periodType: "QUARTER" as const,
  status: "DRAFT",
  startDate: "2099-01-01",
  endDate: "2099-03-31",
  objective: "objetivo de prueba",
  budgetPlanned: 1000,
  budgetActual: 0,
  notes: "nota",
};

describe.skipIf(!hasDb)("roadmaps · integración (DB real)", () => {
  let id = "";

  beforeAll(async () => {
    if (!hasDb) return;
    const s = await prisma.squad.create({
      data: { name: `ZZZRMSQUAD-${Date.now()}`, tribes: ["Platforms"] },
    });
    squadId = s.id;
  });

  afterAll(async () => {
    if (id) {
      const c = new pg.Client({
        connectionString: process.env.DATABASE_URL_UNPOOLED,
        ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost") ? undefined : { rejectUnauthorized: false },
      });
      await c.connect();
      await c.query(
        'DELETE FROM "ActivityLog" WHERE "entityType"=$1 AND "entityId"=$2',
        ["Roadmap", id]
      );
      await c.query('DELETE FROM "Roadmap" WHERE id=$1', [id]);
      if (squadId) {
        await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
      }
      await c.end();
    }
    await prisma.$disconnect();
  });

  it("crea un roadmap y lo incluye en el listado", async () => {
    const r = await createRoadmap({ ...baseInput, squadId }, null);
    id = r.id;
    expect(r.name).toBe(name);
    const list = await listRoadmaps();
    expect(list.some((x) => x.id === id)).toBe(true);
  });

  it("actualiza y registra auditoría (CREATE + STATUS_CHANGE)", async () => {
    await updateRoadmap(
      id,
      { ...baseInput, squadId, status: "IN_PROGRESS", budgetActual: 500 },
      null
    );
    const detail = await getRoadmap(id);
    expect(detail?.status).toBe("IN_PROGRESS");

    const logs = await prisma.activityLog.findMany({
      where: { entityType: "Roadmap", entityId: id },
    });
    expect(logs.some((l) => l.action === "CREATE")).toBe(true);
    expect(
      logs.some((l) => l.action === "STATUS_CHANGE" && l.field === "status")
    ).toBe(true);
  });

  it("elimina (soft) y lo excluye de las lecturas", async () => {
    await deleteRoadmap(id, null);
    expect(await getRoadmap(id)).toBeNull();

    const list = await listRoadmaps();
    expect(list.some((x) => x.id === id)).toBe(false);

    // La fila sigue existiendo con deletedAt (eliminación lógica).
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    const res = await c.query(
      'SELECT "deletedAt" FROM "Roadmap" WHERE id=$1',
      [id]
    );
    await c.end();
    expect(res.rows[0]?.deletedAt).not.toBeNull();
  });
});

describe.skipIf(!hasDb)("período derivado y solapamiento (DB real)", () => {
  it("las fechas salen del período, no del formulario", async () => {
    /*
      Se mandan fechas a propósito y se ignoran: es lo que impide que un roadmap
      declarado Q3 arranque en junio, que fue un bug real en producción.
    */
    const s = await prisma.squad.create({
      data: { name: `ZZZ Periodo ${Date.now()}`, tribes: [] },
    });
    const r = await createRoadmap(
      {
        name: "ZZZ derivado",
        year: 2093,
        quarter: "Q3",
        periodType: "QUARTER",
        squadId: s.id,
        status: "DRAFT",
        startDate: "2093-06-01",
        endDate: "2093-10-01",
      },
      null
    );
    expect(r.startDate?.toISOString().slice(0, 10)).toBe("2093-07-01");
    expect(r.endDate?.toISOString().slice(0, 10)).toBe("2093-09-30");

    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', r.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', s.id);
  });

  it("un semestre cubre seis meses y choca con sus trimestres", async () => {
    const s = await prisma.squad.create({
      data: { name: `ZZZ Semestre ${Date.now()}`, tribes: [] },
    });
    const h2 = await createRoadmap(
      {
        name: "ZZZ H2",
        year: 2092,
        quarter: "Q3",
        periodType: "HALF",
        squadId: s.id,
        status: "DRAFT",
      },
      null
    );
    expect(h2.endDate?.toISOString().slice(0, 10)).toBe("2092-12-31");

    // Q4 cae dentro del semestre: no puede coexistir.
    await expect(
      createRoadmap(
        {
          name: "ZZZ Q4",
          year: 2092,
          quarter: "Q4",
          periodType: "QUARTER",
          squadId: s.id,
          status: "DRAFT",
        },
        null
      )
    ).rejects.toThrow(/overlaps/i);

    // Q1 del mismo año no se toca con H2: sí puede.
    const q1 = await createRoadmap(
      {
        name: "ZZZ Q1",
        year: 2092,
        quarter: "Q1",
        periodType: "QUARTER",
        squadId: s.id,
        status: "DRAFT",
      },
      null
    );
    expect(q1.id).toBeTruthy();

    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE "squadId" = $1', s.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', s.id);
  });
});
