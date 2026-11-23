// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createTask, setTaskStatus } from "@/modules/tasks/service";
import type { TaskFormInput } from "@/modules/tasks/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

function input(over: Partial<TaskFormInput> & { projectId: string }): TaskFormInput {
  return {
    parentId: undefined,
    title: "Tarea",
    description: undefined,
    status: "NOT_STARTED",
    priority: "MEDIUM",
    ownerId: undefined,
    startDate: undefined,
    dueDate: undefined,
    estimatedHours: undefined,
    spentHours: undefined,
    acceptanceCriteria: undefined,
    ...over,
  } as TaskFormInput;
}

async function progressOf(id: string): Promise<number> {
  const t = await prisma.task.findFirst({ where: { id }, select: { progress: true } });
  return t?.progress ?? -1;
}

describe.skipIf(!hasDb)("tasks · propagación de avance (DB real)", () => {
  let roadmapId = "";
  let projectId = "";
  let parentId = "";
  let childAId = "";
  let childBId = "";
  let squadId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-tasks", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-T-${stamp}`, year: 2099, quarter: "Q4", squadId: sq.id, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-TP-${stamp}`, status: "IN_PROGRESS", priority: "MEDIUM" },
    });
    projectId = pr.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    if (projectId) {
      await c.query('DELETE FROM "TaskAssignee" WHERE "taskId" IN (SELECT id FROM "Task" WHERE "projectId"=$1)', [projectId]);
      await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [projectId]);
      await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    }
    if (roadmapId) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    if (squadId) await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.query(
      'DELETE FROM "ActivityLog" WHERE "entityType" IN ($1,$2) AND "createdAt" > now() - interval \'1 hour\'',
      ["Task", "Project"]
    );
    await c.end();
    await prisma.$disconnect();
  });

  it("propaga el avance de subtareas a la tarea padre y al proyecto", async () => {
    const parent = await createTask(input({ projectId, title: "Padre" }), [], null);
    parentId = parent.id;
    const a = await createTask(input({ projectId, parentId, title: "Hija A" }), [], null);
    const b = await createTask(input({ projectId, parentId, title: "Hija B" }), [], null);
    childAId = a.id;
    childBId = b.id;

    // Completar A → padre 50%, proyecto 50%.
    await setTaskStatus(childAId, "COMPLETED", null);
    expect(await progressOf(parentId)).toBe(50);
    const p1 = await prisma.project.findFirst({ where: { id: projectId }, select: { progress: true } });
    expect(p1?.progress).toBe(50);

    // Completar B → padre 100%.
    await setTaskStatus(childBId, "COMPLETED", null);
    expect(await progressOf(parentId)).toBe(100);
  });

  it("respeta el avance manual del padre (no recalcula desde subtareas)", async () => {
    // El override ya no se carga desde el formulario —el avance sale de las
    // subtareas— pero el dominio lo sigue respetando si está puesto en base.
    await prisma.task.update({
      where: { id: parentId },
      data: { progress: 25, progressManual: true },
    });
    // Cambiar una subtarea no debe alterar el padre manual.
    await setTaskStatus(childAId, "IN_PROGRESS", null);
    expect(await progressOf(parentId)).toBe(25);
  });

  it("mantiene el avance derivado aunque haya override manual", async () => {
    // El avance sale de las subtareas CERRADAS: A volvió a "en progreso" y B
    // sigue completada, así que es 1 de 2 = 50 %, mientras el padre declara 25.
    // Los dos valores conviven: el manual ya no destruye al calculado.
    const parent = await prisma.task.findFirst({
      where: { id: parentId },
      select: { progress: true, derivedProgress: true, progressManual: true },
    });
    expect(parent?.progressManual).toBe(true);
    expect(parent?.progress).toBe(25);
    expect(parent?.derivedProgress).toBe(50);
  });

  it("propaga el avance derivado hasta el roadmap", async () => {
    const project = await prisma.project.findFirst({
      where: { id: projectId },
      select: { derivedProgress: true, derivedStart: true, roadmapId: true },
    });
    // El proyecto promedia sus tareas raíz: sólo está el padre, con 25% manual.
    expect(project?.derivedProgress).toBe(25);

    const roadmap = await prisma.roadmap.findFirst({
      where: { id: project!.roadmapId },
      select: { progress: true, derivedProgress: true },
    });
    expect(roadmap?.derivedProgress).toBe(25);
    // Nadie declaró un avance a mano para el roadmap.
    expect(roadmap?.progress).toBeNull();
  });
});
