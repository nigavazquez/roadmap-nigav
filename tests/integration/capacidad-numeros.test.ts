// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { ValidationError } from "@/lib/errors";
import { recomputeProject } from "@/modules/tasks/service";
import { getBacklogSummary, listSprintLoads } from "@/modules/capacity/queries";
import { setCapacity } from "@/modules/capacity/service";

/**
 * La capacidad de un sprint contra la base de verdad: que un árbol desglosado
 * sume lo mismo que su fase, y que la capacidad de otro squad no se cuele por
 * compartir el calendario.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZCAP-${Date.now()}`;

describe.skipIf(!hasDb)("números de capacidad (DB real)", () => {
  let squadA = "", squadB = "", roadmapId = "", projectId = "", sprintId = "";
  let lead = "", dev = "", ajeno = "", baja = "";
  const userIds: string[] = [];

  const usuario = async (suf: string, squadId: string) => {
    const u = await prisma.user.create({
      data: { email: `${marca.toLowerCase()}-${suf}@example.com`, name: `ZZZ ${suf}`, squadId },
      select: { id: true },
    });
    userIds.push(u.id);
    return u.id;
  };

  const tarea = async (
    titulo: string,
    horas: number,
    owner: string,
    opts: { parentId?: string; sprintId?: string | null } = {}
  ) =>
    (
      await prisma.task.create({
        data: {
          projectId,
          title: `${marca}-${titulo}`,
          estimatedHours: horas,
          parentId: opts.parentId ?? null,
          sprintId: opts.sprintId === undefined ? sprintId : opts.sprintId,
          sprintPinned: true,
          assignees: { create: { userId: owner, isOwner: true } },
        },
        select: { id: true },
      })
    ).id;

  const cargaDelSprint = async () => {
    const loads = await listSprintLoads([squadA]);
    const s = loads.find((l) => l.id === sprintId);
    if (!s) throw new Error("no está el sprint de la prueba");
    return s;
  };

  beforeAll(async () => {
    squadA = (await prisma.squad.create({ data: { name: `${marca}-A`, tribes: ["Platforms"] } })).id;
    squadB = (await prisma.squad.create({ data: { name: `${marca}-B`, tribes: ["Platforms"] } })).id;
    roadmapId = (
      await prisma.roadmap.create({
        data: { name: `${marca}-rm`, year: 2099, quarter: "Q4", squadId: squadA, status: "IN_PROGRESS" },
      })
    ).id;
    projectId = (
      await prisma.project.create({
        data: { roadmapId, name: `${marca}-pr`, key: `C${String(Date.now()).slice(-5)}` },
      })
    ).id;
    sprintId = (
      await prisma.sprint.create({
        data: {
          name: `${marca} 1`, year: 2099, number: 140,
          startDate: new Date("2099-03-01"), endDate: new Date("2099-03-14"),
        },
      })
    ).id;

    lead = await usuario("lead", squadA);
    dev = await usuario("dev", squadA);
    ajeno = await usuario("ajeno", squadB);
    baja = await usuario("baja", squadA);
    await prisma.user.update({ where: { id: baja }, data: { isActive: false } });

    // El caso de 92 h propias con 25 h desglosadas, todo en el mismo sprint.
    const padre = await tarea("padre", 92, lead);
    await tarea("hija-1", 15, dev, { parentId: padre });
    await tarea("hija-2", 10, dev, { parentId: padre });
    // Trabajo del squad A a cargo de alguien del squad B.
    await tarea("del-ajeno", 8, ajeno);
    // Una baja anterior con trabajo todavía a su nombre.
    await tarea("de-la-baja", 5, baja);
    // Backlog: un desglose que supera al padre.
    const suelto = await tarea("suelto", 20, lead, { sprintId: null });
    await tarea("suelto-hija", 30, dev, { parentId: suelto, sprintId: null });

    await recomputeProject(projectId);

    await prisma.sprintCapacity.createMany({
      data: [
        { sprintId, userId: lead, availableHours: 100 },
        // Lo cargó el squad B para su gente: no es disponibilidad del A.
        { sprintId, userId: ajeno, availableHours: 40 },
        { sprintId, userId: baja, availableHours: 60 },
      ],
    });
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" = 'SprintCapacity'
         AND "entityId" IN (SELECT id FROM "SprintCapacity" WHERE "sprintId" = $1)`,
      [sprintId]
    );
    await c.query('DELETE FROM "Sprint" WHERE id = $1', [sprintId]);
    await c.query('DELETE FROM "Task" WHERE "projectId" = $1', [projectId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = $1', [projectId]);
    await c.query('DELETE FROM "Project" WHERE id = $1', [projectId]);
    await c.query('DELETE FROM "Roadmap" WHERE id = $1', [roadmapId]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [userIds]);
    await c.query('DELETE FROM "Squad" WHERE id = ANY($1)', [[squadA, squadB]]);
    await c.end();
    await prisma.$disconnect();
  });

  it("un árbol entero en el sprint suma lo mismo que su fase, no el doble", async () => {
    const s = await cargaDelSprint();
    expect(s.totalDemand).toBe(92 + 8 + 5);
  });

  it("quien está dado de baja no aparece: su trabajo queda sin responsable y su capacidad no suma", async () => {
    const s = await cargaDelSprint();
    expect(s.people.some((p) => p.userId === baja)).toBe(false);
    expect(s.unassignedHours).toBe(5);
  });

  it("cada parte se imputa a su responsable", async () => {
    const s = await cargaDelSprint();
    const de = (id: string) => s.people.find((p) => p.userId === id);
    expect(de(lead)?.demandHours).toBe(67);
    expect(de(dev)?.demandHours).toBe(25);
  });

  it("la capacidad que cargó otro squad no se suma", async () => {
    const s = await cargaDelSprint();
    expect(s.totalAvailable).toBe(100);
  });

  it("el responsable de afuera aparece con su demanda, sin disponibilidad ni semáforo", async () => {
    const s = await cargaDelSprint();
    const p = s.people.find((x) => x.userId === ajeno);
    expect(p?.demandHours).toBe(8);
    expect(p?.availableHours).toBeNull();
    expect(p?.semaphore).toBeNull();
  });

  it("el backlog sigue la misma regla", async () => {
    const b = await getBacklogSummary([squadA]);
    expect(b.estimatedHours).toBe(30);
    expect(b.taskCount).toBe(2);
  });

  it("no se puede cargar capacidad a alguien de otro squad", async () => {
    await expect(
      setCapacity({ sprintId, userId: ajeno, availableHours: 99 }, null, [squadA])
    ).rejects.toBeInstanceOf(ValidationError);
    const row = await prisma.sprintCapacity.findFirst({ where: { sprintId, userId: ajeno } });
    expect(Number(row?.availableHours)).toBe(40);
  });

  it("sí a alguien del squad", async () => {
    await setCapacity({ sprintId, userId: dev, availableHours: 30 }, null, [squadA]);
    const s = await cargaDelSprint();
    expect(s.people.find((p) => p.userId === dev)?.availableHours).toBe(30);
  });
});
