// @vitest-environment node
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";

const hasDb = Boolean(process.env.DATABASE_URL);
const name = `ZZZSQUAD-${Date.now()}`;

describe.skipIf(!hasDb)("squads · modelo (DB real)", () => {
  let id = "";

  afterAll(async () => {
    if (id) {
      const c = new pg.Client({
        connectionString: process.env.DIRECT_URL,
        ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
      });
      await c.connect();
      await c.query('DELETE FROM "Squad" WHERE id=$1', [id]);
      await c.end();
    }
    await prisma.$disconnect();
  });

  it("crea un squad con varias tribus y lo lee", async () => {
    const squad = await prisma.squad.create({
      data: { name, tribes: ["Platforms", "Data"] },
    });
    id = squad.id;
    expect(squad.tribes).toEqual(["Platforms", "Data"]);

    const found = await prisma.squad.findFirst({ where: { id } });
    expect(found?.name).toBe(name);
  });

  it("el backfill dejó el squad 'Infraestructura IT' con tribu Platforms", async () => {
    const infra = await prisma.squad.findFirst({
      where: { name: "Infraestructura IT" },
    });
    expect(infra).not.toBeNull();
    expect(infra?.tribes).toContain("Platforms");
  });

  it("el roadmap Q3 quedó enlazado a un squad", async () => {
    const q3 = await prisma.roadmap.findFirst({
      where: { name: "Q3 2026 – Infraestructura IT" },
      include: { squad: true },
    });
    expect(q3?.squad?.name).toBe("Infraestructura IT");
  });
});
