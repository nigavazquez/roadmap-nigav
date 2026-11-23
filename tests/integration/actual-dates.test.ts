// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createPhase } from "@/modules/phases/service";
import { createTask, setTaskStatus } from "@/modules/tasks/service";
import { getTaskDetail } from "@/modules/tasks/queries";
import type { TaskFormInput } from "@/modules/tasks/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe.skipIf(!hasDb)("fechas reales y horas utilizadas (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let taskId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-actual", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-A-${stamp}`, year: 2093, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-AP-${stamp}` },
    });
    projectId = pr.id;
    const ph = await createPhase(projectId, { name: "Fase" }, null);
    const input: TaskFormInput = {
      projectId,
      phaseId: ph.id,
      title: "Tarea con ciclo completo",
      status: "NOT_STARTED",
      priority: "MEDIUM",
    };
    const t = await createTask(input, [], null);
    taskId = t.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    if (projectId) {
      await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [projectId]);
      await c.query('DELETE FROM "Phase" WHERE "projectId"=$1', [projectId]);
      await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    }
    if (roadmapId) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    if (squadId) await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Task','Project','Phase') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  const task = () => prisma.task.findFirstOrThrow({ where: { id: taskId } });

  it("una tarea nueva nace sin fechas reales, sin horas usadas y en 0", async () => {
    const t = await task();
    expect(t.status).toBe("NOT_STARTED");
    expect(t.actualStart).toBeNull();
    expect(t.actualEnd).toBeNull();
    expect(t.spentHours).toBeNull();
    expect(t.progress).toBe(0);
  });

  it("al pasar a en progreso se sella el inicio real", async () => {
    await setTaskStatus(taskId, "IN_PROGRESS", null);
    const t = await task();
    expect(t.actualStart).not.toBeNull();
    expect(t.actualEnd).toBeNull();
  });

  it("un reinicio no borra cuándo arrancó de verdad", async () => {
    const antes = (await task()).actualStart;
    await setTaskStatus(taskId, "NOT_STARTED", null);
    await setTaskStatus(taskId, "IN_PROGRESS", null);
    expect((await task()).actualStart?.getTime()).toBe(antes?.getTime());
  });

  it("al completar se sella el fin real y se derivan las horas utilizadas", async () => {
    await setTaskStatus(taskId, "COMPLETED", null);
    const t = await task();
    expect(t.actualEnd).not.toBeNull();
    // Inicio y fin el mismo día: una jornada.
    expect(Number(t.spentHours)).toBe(8);
    expect(t.progress).toBe(100);
  });

  it("al reabrir se borra el fin real: la tarea no terminó", async () => {
    await setTaskStatus(taskId, "IN_PROGRESS", null);
    const t = await task();
    expect(t.actualEnd).toBeNull();
    expect(t.actualStart).not.toBeNull();
  });

  it("getTaskDetail resuelve todo el contexto del modal en una consulta", async () => {
    const found = await getTaskDetail(taskId);
    expect(found).not.toBeNull();
    expect(found!.projectName).toContain("ZZZTEST-AP");
    expect(found!.phaseName).toBe("Fase");
    // Sin sprint ni bloqueo se devuelven en null, no se omiten.
    expect(found!.sprintName).toBeNull();
    expect(found!.blockerReason).toBeNull();
    expect(found!.task.title).toBe("Tarea con ciclo completo");
  });

  it("una tarea inexistente devuelve null y no revienta", async () => {
    expect(await getTaskDetail("clh0000000000000000000000")).toBeNull();
  });
});
