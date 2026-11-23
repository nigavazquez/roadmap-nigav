// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { listSprintAttention, type SprintAttention } from "@/modules/capacity/attention";
import { setCapacity } from "@/modules/capacity/service";
import { taskFormSchema } from "@/modules/tasks/schema";
import { updateTask } from "@/modules/tasks/service";

/**
 * El modo por atención contra la base de verdad: WIP con frentes y subtareas,
 * composición por tamaño, KTLO contra el foco y flujo de cerradas.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZATT-${Date.now()}`;
const DAY = 86_400_000;

describe.skipIf(!hasDb)("capacidad por atención (DB real)", () => {
  let squadId = "", roadmapId = "", projectId = "", phaseId = "", sprintId = "";
  let ana = "", beto = "", baja = "";
  const userIds: string[] = [];
  const now = new Date();

  const usuario = async (suf: string) => {
    const u = await prisma.user.create({
      data: { email: `${marca.toLowerCase()}-${suf}@example.com`, name: `ZZZ ${suf}`, squadId },
      select: { id: true },
    });
    userIds.push(u.id);
    return u.id;
  };

  const tarea = async (
    titulo: string,
    owner: string | null,
    data: Record<string, unknown> = {}
  ) =>
    (
      await prisma.task.create({
        data: {
          projectId,
          phaseId,
          title: `${marca}-${titulo}`,
          sprintId,
          sprintPinned: true,
          ...(owner ? { assignees: { create: { userId: owner, isOwner: true } } } : {}),
          ...data,
        },
        select: { id: true },
      })
    ).id;

  const sprint = async (): Promise<SprintAttention> => {
    const s = (await listSprintAttention(squadId, 3, now)).find((x) => x.id === sprintId);
    if (!s) throw new Error("no está el sprint de la prueba");
    return s;
  };

  beforeAll(async () => {
    squadId = (
      await prisma.squad.create({
        data: { name: `${marca}-sq`, tribes: ["Platforms"], capacityModel: "ATTENTION" },
      })
    ).id;
    roadmapId = (
      await prisma.roadmap.create({
        data: { name: `${marca}-rm`, year: 2099, quarter: "Q4", squadId, status: "IN_PROGRESS" },
      })
    ).id;
    projectId = (
      await prisma.project.create({
        data: { roadmapId, name: `${marca}-pr`, key: `A${String(Date.now()).slice(-5)}` },
      })
    ).id;
    phaseId = (await prisma.phase.create({ data: { projectId, name: `${marca}-fase` } })).id;
    sprintId = (
      await prisma.sprint.create({
        data: {
          name: `${marca} 1`, year: 2099, number: 150,
          startDate: new Date(now.getTime() - 3 * DAY),
          endDate: new Date(now.getTime() + 10 * DAY),
        },
      })
    ).id;

    ana = await usuario("ana");
    beto = await usuario("beto");
    baja = await usuario("baja");
    await prisma.user.update({ where: { id: baja }, data: { isActive: false } });

    // Ana: tres frentes —uno con su subtarea adentro—, uno bloqueado y un KTLO.
    const t1 = await tarea("t1", ana, { status: "IN_PROGRESS", size: "M" });
    await tarea("t1a", ana, { status: "IN_PROGRESS", parentId: t1 });
    await tarea("t2", ana, { status: "IN_REVIEW", size: "S" });
    await tarea("t3", ana, { status: "IN_PROGRESS", size: "L" });
    await tarea("t4", ana, { status: "BLOCKED" });
    await tarea("t5", ana, { status: "IN_PROGRESS", workKind: "KTLO" });
    // Beto: un frente que está en el backlog, no en el sprint.
    await tarea("t6", beto, { status: "IN_PROGRESS", sprintId: null });
    // Una baja anterior que dejó un frente a su nombre.
    await tarea("t9", baja, { status: "IN_PROGRESS", size: "S", workKind: "BUILD" });
    // Flujo: una cerrada con arranque real y otra sin él.
    await tarea("t7", beto, {
      status: "COMPLETED", size: "S",
      actualStart: new Date(now.getTime() - 2 * DAY), actualEnd: new Date(now.getTime() - DAY),
    });
    await tarea("t8", beto, { status: "COMPLETED", actualEnd: new Date(now.getTime() - DAY) });

    await prisma.sprintCapacity.createMany({
      data: [
        { sprintId, userId: ana, availableHours: 60, ktloPlannedHours: 30 },
        { sprintId, userId: beto, availableHours: 50, ktloPlannedHours: 10, ktloActualHours: 5 },
        { sprintId, userId: baja, availableHours: 80, ktloPlannedHours: 40 },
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
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" = 'Task'
         AND "entityId" IN (SELECT id FROM "Task" WHERE "projectId" = $1)`,
      [projectId]
    );
    await c.query('DELETE FROM "Sprint" WHERE id = $1', [sprintId]);
    await c.query('DELETE FROM "Task" WHERE "projectId" = $1', [projectId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = $1', [projectId]);
    await c.query('DELETE FROM "Phase" WHERE id = $1', [phaseId]);
    await c.query('DELETE FROM "Project" WHERE id = $1', [projectId]);
    await c.query('DELETE FROM "Roadmap" WHERE id = $1', [roadmapId]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [userIds]);
    await c.query('DELETE FROM "Squad" WHERE id = $1', [squadId]);
    await c.end();
    await prisma.$disconnect();
  });

  it("cuenta frentes: la subtarea dentro de su padre es uno, lo bloqueado y el KTLO no", async () => {
    const s = await sprint();
    const a = s.people.find((p) => p.userId === ana);
    expect(a?.wip).toBe(3);
    expect(a?.wipSemaphore).toBe("YELLOW");
  });

  it("el WIP no depende del sprint de la tarea", async () => {
    const s = await sprint();
    const b = s.people.find((p) => p.userId === beto);
    expect(b?.wip).toBe(1);
    expect(b?.wipSemaphore).toBe("GREEN");
    expect(s.wip).toBe(4);
  });

  it("quien está dado de baja no aparece: su frente se cuenta aparte y su foco no suma", async () => {
    const s = await sprint();
    expect(s.people.some((p) => p.userId === baja)).toBe(false);
    expect(s.inactiveOwnerFronts).toBe(1);
    expect(s.focusHours).toBe(110);
  });

  it("compone el sprint por tamaño sin contar el KTLO", async () => {
    const s = await sprint();
    // La S de la persona dada de baja sigue siendo trabajo del sprint.
    expect(s.sizes).toEqual({ S: 2, M: 1, L: 1 });
    expect(s.unsized).toBe(2); // la subtarea y la bloqueada
    expect(s.largeUndivided).toBe(1);
    expect(s.ktloTasks).toBe(1);
  });

  it("mide el KTLO contra el foco: real si hay, planificado si no", async () => {
    const s = await sprint();
    const a = s.people.find((p) => p.userId === ana);
    const b = s.people.find((p) => p.userId === beto);
    expect(a?.ktlo).toEqual({ hours: 30, source: "planned", ratio: 0.5 });
    expect(a?.status).toBe("YELLOW");
    expect(b?.ktlo).toEqual({ hours: 5, source: "actual", ratio: 0.1 });
    expect(b?.status).toBe("GREEN");
    expect(s.ktlo?.source).toBe("mixed");
    expect(s.ktlo?.ratio).toBeCloseTo(35 / 110);
  });

  it("cuenta las cerradas y deja afuera de la mediana las que no tienen arranque", async () => {
    const s = await sprint();
    expect(s.closed.count).toBe(2);
    expect(s.closed.withoutStart).toBe(1);
    expect(s.closed.medianDays.S).not.toBeNull();
    expect(s.closed.medianDays.M).toBeNull();
  });

  it("cargar foco sin KTLO no pisa el KTLO que ya estaba", async () => {
    await setCapacity({ sprintId, userId: beto, availableHours: 40 }, null, [squadId]);
    const row = await prisma.sprintCapacity.findFirst({ where: { sprintId, userId: beto } });
    expect(Number(row?.availableHours)).toBe(40);
    expect(Number(row?.ktloActualHours)).toBe(5);
    await setCapacity(
      { sprintId, userId: beto, availableHours: 40, ktloActualHours: null },
      null,
      [squadId]
    );
    const cleared = await prisma.sprintCapacity.findFirst({ where: { sprintId, userId: beto } });
    expect(cleared?.ktloActualHours).toBeNull();
    expect(Number(cleared?.ktloPlannedHours)).toBe(10);
  });

  it("editar una tarea sin tocar el tipo de trabajo lo conserva; vacío lo borra", async () => {
    const id = await tarea("importada", ana, { workKind: "BUILD", size: "M" });
    const base = {
      projectId, phaseId, title: `${marca}-importada`,
      status: "NOT_STARTED", priority: "MEDIUM", ownerId: ana,
    };
    await updateTask(id, taskFormSchema.parse({ ...base, title: `${marca}-renombrada` }), [], null);
    let t = await prisma.task.findFirst({ where: { id } });
    expect(t?.workKind).toBe("BUILD");
    expect(t?.size).toBe("M");

    await updateTask(id, taskFormSchema.parse({ ...base, workKind: "", size: "L" }), [], null);
    t = await prisma.task.findFirst({ where: { id } });
    expect(t?.workKind).toBeNull();
    expect(t?.size).toBe("L");
  });
});
