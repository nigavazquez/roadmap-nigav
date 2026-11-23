// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import * as rounds from "@/modules/wishlist-rounds/service";
import * as wishlist from "@/modules/wishlist/service";
import { getRound } from "@/modules/wishlist-rounds/queries";

/**
 * El ciclo de una ronda, con su candado.
 *
 * Lo que fija: que cerrar la carga vuelva inmutables los pedidos —que es toda la
 * diferencia entre un cierre y un aviso por chat— y que reabrir deje dicho por
 * qué. En el repositorio no hay ninguna máquina de estados con guardas, así que
 * el candado es código de servicio y hay que probarlo como tal.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZRONDA-${Date.now()}`;
const TRIBU = `${marca}-tribu`;

describe.skipIf(!hasDb)("la ronda y su candado (DB real)", () => {
  let actorId = "";
  let roundId = "";

  beforeAll(async () => {
    const actor = await prisma.user.create({
      data: { email: `${marca}@example.com`, name: marca, role: "TECHNICAL_LEAD" },
    });
    actorId = actor.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "WishlistItem" WHERE "requestedById" = $1', [actorId]);
    await c.query('DELETE FROM "WishlistRoundReopen" WHERE "actorId" = $1', [actorId]);
    await c.query('DELETE FROM "WishlistRound" WHERE tribe = $1', [TRIBU]);
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = $1', [actorId]);
    await c.query('DELETE FROM "User" WHERE id = $1', [actorId]);
    await c.end();
    await prisma.$disconnect();
  });

  it("abrir una ronda la deja lista para cargar", async () => {
    const round = await rounds.openRound(
      { tribe: TRIBU, year: 2099, quarter: "Q1" },
      actorId
    );
    roundId = round.id;
    expect(round.closedAt).toBeNull();
    expect(round.status).toBe("CAPTURING");
  });

  it("una tribu no puede tener dos rondas sin cerrar", async () => {
    await expect(
      rounds.openRound({ tribe: TRIBU, year: 2099, quarter: "Q2" }, actorId)
    ).rejects.toThrow(/already has round/i);
  });

  it("con la carga abierta entra un pedido", async () => {
    const item = await wishlist.captureItem(
      {
        title: `${marca} pedido`,
        problem: "algo que duele",
        tribe: TRIBU,
        requesterArea: "Finance",
        requestedById: actorId,
        outcome: null,
        okrRef: null,
        kpiNote: null,
        impact: null,
        urgency: null,
        tshirt: null,
      },
      actorId
    );
    expect(item.roundId).toBe(roundId);
    expect(item.code).toMatch(/^W-\d{4}$/);
    // Sin los dos niveles no hay puntaje: sin evaluar no es evaluado en bajo.
    expect(item.score).toBeNull();
    expect(item.priority).toBeNull();
  });

  it("cerrar la carga la vuelve inmutable", async () => {
    await rounds.closeRound(roundId, actorId);

    await expect(
      wishlist.captureItem(
        {
          title: `${marca} tarde`,
          problem: "llegó después",
          tribe: TRIBU,
          requesterArea: "CEO",
          requestedById: actorId,
          outcome: null,
          okrRef: null,
          kpiNote: null,
          impact: null,
          urgency: null,
          tshirt: null,
        },
        actorId
      )
    ).rejects.toThrow(/no open intake round/i);
  });

  it("tampoco se puede editar un pedido de una ronda cerrada", async () => {
    const item = await prisma.wishlistItem.findFirstOrThrow({
      where: { roundId },
    });
    await expect(
      wishlist.triageItem(
        item.id,
        { impact: "HIGH", urgency: "HIGH", dependsOnTribes: [], ownerId: null },
        actorId
      )
    ).rejects.toThrow(/closed/i);
  });

  it("cerrar dos veces se rechaza", async () => {
    await expect(rounds.closeRound(roundId, actorId)).rejects.toThrow(
      /already closed/i
    );
  });

  it("reabrir exige el motivo, y lo guarda con quién y cuándo", async () => {
    await rounds.reopenRound(
      roundId,
      { reason: "entraron tres pedidos de Finance después del cierre" },
      actorId
    );

    const round = await getRound(roundId);
    expect(round?.closedAt).toBeNull();
    expect(round?.status).toBe("CAPTURING");
    expect(round?.reopens).toHaveLength(1);
    expect(round?.reopens[0].reason).toMatch(/tres pedidos de Finance/);
    expect(round?.reopens[0].actor?.id).toBe(actorId);
  });

  it("reabierta, vuelve a aceptar cambios", async () => {
    const item = await prisma.wishlistItem.findFirstOrThrow({
      where: { roundId },
    });
    const after = await wishlist.triageItem(
      item.id,
      { impact: "HIGH", urgency: "MEDIUM", dependsOnTribes: [], ownerId: null },
      actorId
    );
    // El puntaje se recalcula solo: nadie lo escribió.
    expect(after.score).toBe(5);
    expect(after.priority).toBe("P1");
  });

  it("el historial guarda todas las reaperturas, no sólo la última", async () => {
    await rounds.closeRound(roundId, actorId);
    await rounds.reopenRound(
      roundId,
      { reason: "faltaba el pedido de conciliación de Comex" },
      actorId
    );

    const round = await getRound(roundId);
    expect(round?.reopens).toHaveLength(2);
    // La más reciente primero.
    expect(round?.reopens[0].reason).toMatch(/Comex/);
  });

  it("una reapertura sin motivo no llega al servicio", async () => {
    const { reopenRoundSchema } = await import(
      "@/modules/wishlist-rounds/schema"
    );
    expect(reopenRoundSchema.safeParse({ reason: "   " }).success).toBe(false);
    expect(reopenRoundSchema.safeParse({ reason: "porque sí" }).success).toBe(
      false
    );
  });
});
