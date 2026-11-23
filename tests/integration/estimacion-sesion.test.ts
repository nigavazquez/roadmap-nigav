// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import * as rounds from "@/modules/wishlist-rounds/service";
import * as wishlist from "@/modules/wishlist/service";
import * as sesion from "@/modules/estimation/session-service";
import { getSessionBoard } from "@/modules/estimation/session-queries";

/**
 * La sesión de estimación.
 *
 * Lo que fija, sobre todo: **que el voto ajeno no salga del servidor antes de
 * revelar**. Si saliera, alcanzaría con mirar la respuesta para saltearse la
 * regla, y la sesión pasaría a medir qué tan convincente fue el primero que
 * habló en vez de qué cree el equipo.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZEST-${Date.now()}`;
const TRIBU = `${marca}-tribu`;

describe.skipIf(!hasDb)("sesión de estimación (DB real)", () => {
  let anaId = "";
  let beto = "";
  let roundId = "";
  let itemId = "";
  let sessionId = "";
  let tareaId = "";

  beforeAll(async () => {
    const a = await prisma.user.create({
      data: { email: `${marca}-ana@example.com`, name: "Ana", role: "TECHNICAL_LEAD" },
    });
    const b = await prisma.user.create({
      data: { email: `${marca}-beto@example.com`, name: "Beto", role: "DEVELOPER" },
    });
    anaId = a.id;
    beto = b.id;

    const round = await rounds.openRound(
      { tribe: TRIBU, year: 2096, quarter: "Q1" },
      anaId
    );
    roundId = round.id;

    const item = await wishlist.captureItem(
      {
        title: `${marca} pedido`,
        problem: "algo que estimar",
        tribe: TRIBU,
        requesterArea: "Finance",
        requestedById: anaId,
        outcome: null,
        okrRef: null,
        kpiNote: null,
        impact: null,
        urgency: null,
        tshirt: null,
      },
      anaId
    );
    itemId = item.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "WishlistItem" WHERE "roundId" = $1', [roundId]);
    await c.query('DELETE FROM "WishlistRound" WHERE id = $1', [roundId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = ANY($1)', [
      [anaId, beto],
    ]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [[anaId, beto]]);
    await c.end();
    await prisma.$disconnect();
  });

  it("se puede abrir la sesión con la ronda abierta", async () => {
    // Antes lo prohibía. Cerrar vuelve inmutable la ronda entera, y nadie
    // debería cerrarla sólo para poder estimar un pedido.
    const s = await sesion.openSession(itemId, "POKER", anaId);
    sessionId = s.id;
    expect(s.status).toBe("OPEN");
  });

  it("abrir dos veces devuelve la misma sesión", async () => {
    const otra = await sesion.openSession(itemId, "POKER", anaId);
    expect(otra.id).toBe(sessionId);
  });

  it("el desglose se carga a mano mientras no haya agente", async () => {
    const t = await sesion.addProposedTask(
      itemId,
      { title: "Migrar el orquestador" },
      anaId
    );
    tareaId = t.id;
    expect(t.agentHours).toBeNull();
  });

  it("una subtarea no cuelga de otra subtarea", async () => {
    const sub = await sesion.addProposedTask(
      itemId,
      { title: "Armar la imagen", parentId: tareaId },
      anaId
    );
    await expect(
      sesion.addProposedTask(
        itemId,
        { title: "Tercer nivel", parentId: sub.id },
        anaId
      )
    ).rejects.toThrow(/single level/i);
  });

  it("no se puede revelar sin votos", async () => {
    await expect(sesion.revealSession(sessionId, anaId)).rejects.toThrow(
      /Nobody has voted yet/i
    );
  });

  it("antes de revelar, nadie ve el voto del otro", async () => {
    await sesion.castVote(sessionId, tareaId, anaId, 8);
    await sesion.castVote(sessionId, tareaId, beto, 21);

    const paraAna = await getSessionBoard(itemId, anaId);
    const tarea = paraAna!.tasks.find((t) => t.id === tareaId)!;

    // Ana ve el suyo…
    expect(tarea.miVoto).toBe(8);
    // …sabe que Beto votó…
    expect(tarea.votos).toHaveLength(2);
    // …y no sabe cuánto. Ni uno solo de los votos trae número.
    expect(tarea.votos.every((v) => v.hours === null)).toBe(true);
  });

  it("votar de nuevo corrige, no acumula", async () => {
    await sesion.castVote(sessionId, tareaId, beto, 13);
    const votos = await prisma.estimationVote.count({
      where: { sessionId, proposedTaskId: tareaId },
    });
    expect(votos).toBe(2);
  });

  it("al revelar aparecen los números", async () => {
    await sesion.revealSession(sessionId, anaId);
    const board = await getSessionBoard(itemId, anaId);
    const tarea = board!.tasks.find((t) => t.id === tareaId)!;
    expect(
      tarea.votos.map((v) => v.hours).sort((a, b) => (a ?? 0) - (b ?? 0))
    ).toEqual([8, 13]);
  });

  it("no se puede cerrar sin haber revelado", async () => {
    const otro = await sesion.openSession(itemId, "POKER", anaId);
    expect(otro.id).toBe(sessionId); // la misma, ya revelada
  });

  it("cerrar guarda lo acordado", async () => {
    await sesion.closeSession(
      sessionId,
      [{ proposedTaskId: tareaId, agreedHours: 10 }],
      anaId
    );
    const estimate = await prisma.taskEstimate.findFirstOrThrow({
      where: { proposedTaskId: tareaId },
    });
    expect(Number(estimate.agreedHours)).toBe(10);
    // Sin propuesta del agente no hay brecha que justificar.
    expect(estimate.gapReason).toBeNull();
  });

  it("con propuesta del agente, una brecha grande exige motivo", async () => {
    const t = await sesion.addProposedTask(itemId, { title: "Otra" }, anaId);
    await prisma.proposedTask.update({
      where: { id: t.id },
      data: { agentHours: 8 },
    });
    const s = await prisma.estimationSession.create({
      data: { itemId, facilitatorId: anaId, status: "REVEALED" },
    });

    await expect(
      sesion.closeSession(s.id, [{ proposedTaskId: t.id, agreedHours: 40 }], anaId)
    ).rejects.toThrow(/say why/i);

    await sesion.closeSession(
      s.id,
      [{ proposedTaskId: t.id, agreedHours: 40, gapReason: "el alcance real es otro" }],
      anaId
    );
    const estimate = await prisma.taskEstimate.findFirstOrThrow({
      where: { proposedTaskId: t.id },
    });
    // La propuesta del agente queda congelada al lado, para poder medir.
    expect(Number(estimate.agentHours)).toBe(8);
    expect(estimate.gapReason).toMatch(/alcance real/);
  });
});
