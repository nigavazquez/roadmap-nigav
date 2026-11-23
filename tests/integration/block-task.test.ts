// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { blockTask, createTask, resolveTaskBlockers, setTaskStatus } from "@/modules/tasks/service";
import type { TaskFormInput } from "@/modules/tasks/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

const input = (over: Partial<TaskFormInput>): TaskFormInput => ({
  projectId: "",
  title: "Tarea",
  status: "NOT_STARTED",
  priority: "MEDIUM",
  ...over,
});

describe.skipIf(!hasDb)("bloqueo de tareas (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let taskId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-block", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-B-${stamp}`, year: 2097, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-BP-${stamp}` },
    });
    projectId = pr.id;
    const t = await createTask(input({ projectId, title: "Tarea a bloquear" }), [], null);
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
      await c.query('DELETE FROM "Blocker" WHERE "projectId"=$1', [projectId]);
      await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [projectId]);
      await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    }
    if (roadmapId) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    if (squadId) await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Task','Project','Blocker') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  const openBlockers = () =>
    prisma.blocker.findMany({
      where: { taskId, status: { not: "RESOLVED" } },
      orderBy: { detectedAt: "desc" },
    });

  it("bloquear registra el motivo y mueve la tarea", async () => {
    await blockTask(
      taskId,
      {
        projectId,
        description: "Esperando acceso a la SA de Dataform",
        ownerId: null,
        expectedResolutionAt: "2026-08-25",
      },
      null
    );

    const task = await prisma.task.findFirstOrThrow({ where: { id: taskId } });
    expect(task.status).toBe("BLOCKED");

    const blockers = await openBlockers();
    expect(blockers).toHaveLength(1);
    expect(blockers[0].description).toBe("Esperando acceso a la SA de Dataform");
    // El bloqueo queda colgado del proyecto, así que también sale en /blockers.
    expect(blockers[0].projectId).toBe(projectId);
  });

  it("re-bloquear actualiza el motivo en vez de acumular bloqueos", async () => {
    await blockTask(
      taskId,
      { projectId, description: "Ahora falta el rol de GCP", ownerId: null, expectedResolutionAt: null },
      null
    );
    const blockers = await openBlockers();
    expect(blockers).toHaveLength(1);
    expect(blockers[0].description).toBe("Ahora falta el rol de GCP");
  });

  it("al salir de bloqueado, el bloqueo se da por resuelto", async () => {
    await setTaskStatus(taskId, "IN_PROGRESS", null);
    await resolveTaskBlockers(taskId, null);

    expect(await openBlockers()).toHaveLength(0);
    const all = await prisma.blocker.findMany({ where: { taskId } });
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe("RESOLVED");
    expect(all[0].resolvedAt).not.toBeNull();
  });
});
