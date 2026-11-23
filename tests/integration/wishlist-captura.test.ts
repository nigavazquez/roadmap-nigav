// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import * as rounds from "@/modules/wishlist-rounds/service";
import * as wishlist from "@/modules/wishlist/service";
import {
  listWishlistPaged,
  proposedRanking,
  similarInTribe,
  wishlistStageCounts,
} from "@/modules/wishlist/queries";

/**
 * La captura, las dependencias y el orden.
 *
 * Los casos vienen de la planilla real del Q3: tres pedidos esperando al mismo,
 * un pedido que se declara dependiente de sí mismo, y títulos repetidos hasta
 * cuatro veces. Todo eso entró a mano en una hoja porque nada lo frenaba.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZCAP-${Date.now()}`;
const TRIBU = `${marca}-tribu`;

const base = {
  problem: "algo que duele",
  tribe: TRIBU,
  requesterArea: "Finance",
  outcome: null,
  okrRef: null,
  kpiNote: null,
  impact: null,
  urgency: null,
  tshirt: null,
};

describe.skipIf(!hasDb)("captura, dependencias y orden (DB real)", () => {
  let actorId = "";
  let roundId = "";
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const actor = await prisma.user.create({
      data: { email: `${marca}@example.com`, name: marca, role: "TECHNICAL_LEAD" },
    });
    actorId = actor.id;
    const round = await rounds.openRound(
      { tribe: TRIBU, year: 2098, quarter: "Q1" },
      actorId
    );
    roundId = round.id;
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
      'DELETE FROM "WishlistItemDependency" WHERE "itemId" IN (SELECT id FROM "WishlistItem" WHERE "roundId" = $1)',
      [roundId]
    );
    await c.query('DELETE FROM "WishlistItem" WHERE "roundId" = $1', [roundId]);
    await c.query('DELETE FROM "WishlistRound" WHERE id = $1', [roundId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = $1', [actorId]);
    await c.query('DELETE FROM "User" WHERE id = $1', [actorId]);
    await c.end();
    await prisma.$disconnect();
  });

  const capturar = async (clave: string, extra: Record<string, unknown> = {}) => {
    const item = await wishlist.captureItem(
      { ...base, title: `${marca} ${clave}`, requestedById: actorId, ...extra },
      actorId
    );
    ids[clave] = item.id;
    return item;
  };

  it("el código lo pone el sistema y no se repite", async () => {
    const a = await capturar("bloqueante");
    const b = await capturar("dependiente-1");
    expect(a.code).toMatch(/^W-\d{4}$/);
    expect(b.code).not.toBe(a.code);
  });

  it("el puntaje se deriva, y cambiar la evaluación lo recalcula", async () => {
    const item = await capturar("evaluado", { impact: "HIGH", urgency: "HIGH" });
    expect(item.score).toBe(6);
    expect(item.priority).toBe("P1");

    const after = await wishlist.triageItem(
      item.id,
      { impact: "LOW", urgency: "LOW", dependsOnTribes: [], ownerId: null },
      actorId
    );
    expect(after.score).toBe(2);
    expect(after.priority).toBe("P3");
  });

  it("un pedido no puede depender de sí mismo", async () => {
    await expect(
      wishlist.addDependency(ids["bloqueante"], ids["bloqueante"], actorId)
    ).rejects.toThrow(/on itself|of itself/i);
  });

  it("tres pedidos pueden esperar al mismo", async () => {
    await capturar("dependiente-2");
    await capturar("dependiente-3");
    for (const clave of ["dependiente-1", "dependiente-2", "dependiente-3"]) {
      await wishlist.addDependency(ids[clave], ids["bloqueante"], actorId);
    }
    const deps = await prisma.wishlistItemDependency.count({
      where: { dependsOnId: ids["bloqueante"] },
    });
    expect(deps).toBe(3);
  });

  it("una dependencia que cierra un ciclo se rechaza nombrando el lazo", async () => {
    await expect(
      wishlist.addDependency(ids["bloqueante"], ids["dependiente-1"], actorId)
    ).rejects.toThrow(/bites its own tail/i);
  });

  it("el orden propuesto pone al bloqueante antes que a los que esperan", async () => {
    const orden = await proposedRanking(roundId);
    const puesto = new Map(orden.map((o) => [o.id, o.rank]));
    for (const clave of ["dependiente-1", "dependiente-2", "dependiente-3"]) {
      expect(puesto.get(ids["bloqueante"])!).toBeLessThan(puesto.get(ids[clave])!);
    }
    const bloqueante = orden.find((o) => o.id === ids["bloqueante"]);
    expect(bloqueante?.unblocks).toBe(3);
  });

  it("los pedidos sin impacto declarado quedan al final de la cola", async () => {
    const conImpacto = await capturar("con-okr", {
      okrRef: "FIN O2 KR3",
      impact: "LOW",
      urgency: "LOW",
    });
    const orden = await proposedRanking(roundId);
    const puesto = new Map(orden.map((o) => [o.id, o.rank]));
    // Sin impacto y con puntaje máximo queda detrás del que declara OKR con el
    // puntaje mínimo: es la regla que pidió el área.
    expect(puesto.get(conImpacto.id)!).toBeLessThan(
      puesto.get(ids["evaluado"])!
    );
  });

  it("se puede ordenar con la carga abierta", async () => {
    /*
      Lo exigía cerrada, y se sacó a propósito: cerrar vuelve inmutable la ronda
      entera, así que nadie debería cerrar la carga sólo para destrabar una
      pantalla. El riesgo —que el orden quede viejo— se avisa, no se previene.
    */
    const orden = await proposedRanking(roundId);
    await wishlist.saveRanking(
      roundId,
      orden.map((o) => o.id),
      actorId
    );
    const primero = await prisma.wishlistItem.findFirstOrThrow({
      where: { id: orden[0].id },
    });
    expect(primero.rank).toBe(1);
  });

  it("marcar duplicado exige de cuál, y descartar exige motivo", async () => {
    const dup = await capturar("duplicado");
    const after = await wishlist.disposeItem(
      dup.id,
      { disposition: "DUPLICATE", duplicateOfId: ids["bloqueante"] },
      actorId
    );
    expect(after.disposition).toBe("DUPLICATE");
    expect(after.duplicateOfId).toBe(ids["bloqueante"]);

    await expect(
      wishlist.disposeItem(
        dup.id,
        { disposition: "DUPLICATE", duplicateOfId: dup.id },
        actorId
      )
    ).rejects.toThrow(/on itself|of itself/i);
  });

  it("descartar no exige haber evaluado", async () => {
    const sinEvaluar = await capturar("a-descartar");
    const after = await wishlist.disposeItem(
      sinEvaluar.id,
      {
        disposition: "DISCARDED",
        discardReason: "lo resuelve el proveedor sin desarrollo",
      },
      actorId
    );
    expect(after.disposition).toBe("DISCARDED");
    expect(after.score).toBeNull();
  });

  it("las situaciones derivadas son excluyentes: suman el total", async () => {
    const counts = await wishlistStageCounts({ roundId });
    const total = await prisma.wishlistItem.count({ where: { roundId } });
    const suma =
      counts.UNEVALUATED + counts.EVALUATED + counts.RANKED + counts.DISPOSED;
    expect(suma).toBe(total);
  });

  it("el techo de alcance no se puede ampliar con el filtro", async () => {
    const fuera = await listWishlistPaged({
      roundId,
      tribes: ["otra-tribu"],
      tribe: TRIBU,
    });
    expect(fuera.total).toBe(0);
  });

  it("un pedido parecido se ofrece como candidato a duplicado", async () => {
    const parecidos = await similarInTribe(TRIBU, {
      title: `${marca} bloqueante`,
      problem: "algo que duele",
    });
    expect(parecidos.map((p) => p.id)).toContain(ids["bloqueante"]);
  });

  it("un pedido parecido de otra tribu no se ofrece", async () => {
    const parecidos = await similarInTribe("tribu-ajena", {
      title: `${marca} bloqueante`,
      problem: "algo que duele",
    });
    expect(parecidos).toEqual([]);
  });
});
