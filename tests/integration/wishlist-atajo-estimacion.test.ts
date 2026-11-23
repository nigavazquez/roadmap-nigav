// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import * as rounds from "@/modules/wishlist-rounds/service";
import * as wishlist from "@/modules/wishlist/service";
import { listWishlistPaged } from "@/modules/wishlist/queries";

/**
 * El listado tiene que decir si hay una estimación en curso.
 *
 * De eso depende que el renglón muestre el atajo en lugar de esconderlo en el
 * menú. Lo que se fija acá es el dato, que es lo que la pantalla lee: que venga
 * la sesión **más reciente**, porque si el listado eligiera una y el tablero
 * otra, el renglón ofrecería entrar a una estimación distinta de la que se
 * abriría.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZEST-${Date.now()}`;
const TRIBU = `${marca}-tribu`;

describe.skipIf(!hasDb)("el atajo a la estimación en el renglón (DB real)", () => {
  let actorId = "";
  let roundId = "";
  let sinSesion = "";
  let conSesion = "";
  let cerrada = "";

  beforeAll(async () => {
    const actor = await prisma.user.create({
      data: { email: `${marca}@example.com`, name: marca, role: "TECHNICAL_LEAD" },
    });
    actorId = actor.id;
    const round = await rounds.openRound(
      { tribe: TRIBU, year: 2097, quarter: "Q1" },
      actorId
    );
    roundId = round.id;

    const capturar = async (clave: string) => {
      const item = await wishlist.captureItem(
        {
          title: `${marca} ${clave}`,
          problem: "algo que duele",
          tribe: TRIBU,
          requesterArea: "Finance",
          outcome: null,
          okrRef: null,
          kpiNote: null,
          impact: null,
          urgency: null,
          tshirt: null,
          requestedById: actorId,
        },
        actorId
      );
      return item.id;
    };
    sinSesion = await capturar("sin");
    conSesion = await capturar("con");
    cerrada = await capturar("cerrada");

    await prisma.estimationSession.create({
      data: { itemId: conSesion, facilitatorId: actorId },
    });
    await prisma.estimationSession.create({
      data: { itemId: cerrada, facilitatorId: actorId, status: "CLOSED" },
    });
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query(
      'DELETE FROM "EstimationSession" WHERE "itemId" IN (SELECT id FROM "WishlistItem" WHERE "roundId" = $1)',
      [roundId]
    );
    await c.query('DELETE FROM "WishlistItem" WHERE "roundId" = $1', [roundId]);
    await c.query('DELETE FROM "WishlistRound" WHERE id = $1', [roundId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = $1', [actorId]);
    await c.query('DELETE FROM "User" WHERE id = $1', [actorId]);
    await c.end();
    await prisma.$disconnect();
  });

  const traer = async () => {
    const { items } = await listWishlistPaged({ tribes: [TRIBU], tribe: TRIBU });
    return new Map(items.map((i) => [i.id, i]));
  };

  it("sin sesión no trae ninguna, y el renglón no tiene nada que ofrecer", async () => {
    const i = (await traer()).get(sinSesion);
    expect(i?.sessions).toEqual([]);
  });

  it("con una sesión abierta trae su estado", async () => {
    const i = (await traer()).get(conSesion);
    expect(i?.sessions.map((s) => s.status)).toEqual(["OPEN"]);
  });

  it("una sesión cerrada también viaja: el renglón decide, no la consulta", async () => {
    /*
      La consulta no filtra por estado a propósito. Si filtrara, «cerrada» y
      «no hay» llegarían iguales a la pantalla, y son cosas distintas: la
      primera puede querer mostrarse algún día y la segunda no.
    */
    const i = (await traer()).get(cerrada);
    expect(i?.sessions.map((s) => s.status)).toEqual(["CLOSED"]);
  });

  it("con dos sesiones trae la más reciente, la misma que abre el tablero", async () => {
    await prisma.estimationSession.create({
      data: { itemId: cerrada, facilitatorId: actorId, status: "OPEN" },
    });
    const i = (await traer()).get(cerrada);
    expect(i?.sessions).toHaveLength(1);
    expect(i?.sessions[0]?.status).toBe("OPEN");
  });
});
