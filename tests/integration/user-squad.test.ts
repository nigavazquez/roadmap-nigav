// @vitest-environment node
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createInvitedUser, setUserSquad } from "@/modules/users/service";
import { listSquadMembers } from "@/modules/capacity/queries";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

/**
 * Prefijo `ZZZ` como el resto de las pruebas contra base real: ordena al final
 * de cualquier listado y hace obvio, si algo queda sin limpiar, que es basura de
 * una prueba y no un dato de alguien.
 */
const SQUAD_A = `ZZZUSQ-A-${stamp}`;
const SQUAD_B = `ZZZUSQ-B-${stamp}`;
const EMAIL = `zzzusq-${stamp}@example.com`;

describe.skipIf(!hasDb)("pertenencia al squad (DB real)", () => {
  const squadIds: string[] = [];
  let userId = "";

  afterAll(async () => {
    const c = new pg.Client({
      connectionString:
        process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    if (userId) {
      await c.query(
        'DELETE FROM "ActivityLog" WHERE "entityType"=$1 AND "entityId"=$2',
        ["User", userId]
      );
      await c.query('DELETE FROM "User" WHERE id=$1', [userId]);
    }
    if (squadIds.length > 0) {
      await c.query('DELETE FROM "Squad" WHERE id = ANY($1)', [squadIds]);
    }
    await c.end();
    await prisma.$disconnect();
  });

  it("invitar con squad lo guarda", async () => {
    const a = await prisma.squad.create({
      data: { name: SQUAD_A, tribes: ["Platforms"], isActive: true },
      select: { id: true },
    });
    const b = await prisma.squad.create({
      data: { name: SQUAD_B, tribes: ["Platforms"], isActive: true },
      select: { id: true },
    });
    squadIds.push(a.id, b.id);

    const user = await createInvitedUser(
      { email: EMAIL, name: "ZZZ Prueba", role: "DEVELOPER", squadId: a.id, projects: [] },
      null
    );
    userId = user.id;

    const row = await prisma.user.findUnique({
      where: { id: userId },
      select: { squadId: true },
    });
    expect(row?.squadId).toBe(a.id);
  });

  it("cambiar de squad audita el valor anterior y el nuevo", async () => {
    const [a, b] = squadIds;
    await setUserSquad(userId, b, null);

    const log = await prisma.activityLog.findFirst({
      where: { entityType: "User", entityId: userId, field: "squadId" },
      orderBy: { createdAt: "desc" },
      select: { oldValue: true, newValue: true },
    });
    expect(log).toEqual({ oldValue: a, newValue: b });
  });

  it("volver a poner el mismo squad no deja una fila de auditoría de más", async () => {
    // Auditar un cambio que no cambió nada convierte el historial en ruido.
    const before = await prisma.activityLog.count({
      where: { entityType: "User", entityId: userId, field: "squadId" },
    });
    await setUserSquad(userId, squadIds[1], null);
    const after = await prisma.activityLog.count({
      where: { entityType: "User", entityId: userId, field: "squadId" },
    });
    expect(after).toBe(before);
  });

  it("un squad inexistente se rechaza", async () => {
    await expect(setUserSquad(userId, "no_existe", null)).rejects.toThrow();
  });

  it("un squad dado de baja también se rechaza", async () => {
    // Asignar a alguien a un squad inactivo lo dejaría fuera de todos los
    // selectores sin que nada avise.
    const muerto = await prisma.squad.create({
      data: { name: `ZZZUSQ-OFF-${stamp}`, tribes: [], isActive: false },
      select: { id: true },
    });
    squadIds.push(muerto.id);
    await expect(setUserSquad(userId, muerto.id, null)).rejects.toThrow();
  });

  it("un squad sin personas no se rellena con gente de otros squads", async () => {
    // El vacío es distinguible y significa "falta decir quién lo integra".
    // Rellenarlo daría un reparto de horas entre gente ajena, que no es un
    // recorte flojo sino un número equivocado.
    const vacio = squadIds[0];
    expect(await listSquadMembers([vacio])).toEqual([]);

    const conGente = await listSquadMembers([squadIds[1]]);
    expect(conGente.map((m) => m.id)).toContain(userId);
  });

  it("sin squad elegido se consideran las personas de todo el alcance", async () => {
    const todos = await listSquadMembers(null);
    expect(todos.length).toBeGreaterThan(0);
    expect(todos.map((m) => m.id)).toContain(userId);
  });
});
