// @vitest-environment node
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createSquad, updateSquad, deleteSquad } from "@/modules/squads/service";
import { getSquad, listSquads } from "@/modules/squads/queries";

const hasDb = Boolean(process.env.DATABASE_URL);
const name = `ZZZSQUADSVC-${Date.now()}`;

describe.skipIf(!hasDb)("squads · service (DB real)", () => {
  let id = "";

  afterAll(async () => {
    if (id) {
      const c = new pg.Client({
        connectionString: process.env.DIRECT_URL,
        ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
      });
      await c.connect();
      await c.query(
        'DELETE FROM "ActivityLog" WHERE "entityType"=$1 AND "entityId"=$2',
        ["Squad", id]
      );
      await c.query('DELETE FROM "Squad" WHERE id=$1', [id]);
      await c.end();
    }
    await prisma.$disconnect();
  });

  it("crea, lista y actualiza tribus", async () => {
    const s = await createSquad(
      { name, tribes: ["Platforms"], isActive: true, capacityModel: "HOURS", wipLimit: 3 },
      null
    );
    id = s.id;
    expect((await listSquads()).some((x) => x.id === id)).toBe(true);

    await updateSquad(
      id,
      { name, tribes: ["Platforms", "Data"], isActive: true, capacityModel: "ATTENTION", wipLimit: 2 },
      null
    );
    const detail = await getSquad(id);
    expect(detail?.tribes).toEqual(["Platforms", "Data"]);
    expect(detail?.capacityModel).toBe("ATTENTION");
    expect(detail?.wipLimit).toBe(2);
  });

  it("elimina (soft) y lo excluye de las lecturas", async () => {
    await deleteSquad(id, null);
    expect(await getSquad(id)).toBeNull();
  });
});
