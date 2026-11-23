// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createPhase, deletePhase } from "@/modules/phases/service";
import { createTask } from "@/modules/tasks/service";
import type { TaskFormInput } from "@/modules/tasks/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe.skipIf(!hasDb)("phases · integración (DB real)", () => {
  let roadmapId = "";
  let projectId = "";
  let phaseId = "";
  let taskId = "";
  let squadId = "";

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost") ? undefined : { rejectUnauthorized: false },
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
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Phase','Task','Project') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  it("crea fase, asigna una tarea y agrupa", async () => {
    const sq = await ensureSquad("TEST-SQUAD-phases", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-PH-${stamp}`, year: 2099, quarter: "Q1", squadId: sq.id, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-PHP-${stamp}`, status: "IN_PROGRESS", priority: "MEDIUM" },
    });
    projectId = pr.id;

    const phase = await createPhase(projectId, { name: "Inicio y alcance" }, null);
    phaseId = phase.id;
    expect(phase.order).toBe(0);

    const task = await createTask(
      { projectId, phaseId, title: "Relevar", status: "NOT_STARTED", priority: "MEDIUM", progress: 0, progressManual: false } as TaskFormInput,
      [],
      null
    );
    taskId = task.id;
    expect(task.phaseId).toBe(phaseId);
  });

  it("al eliminar la fase, la tarea queda sin fase (no se borra)", async () => {
    await deletePhase(phaseId, null);
    const task = await prisma.task.findFirst({ where: { id: taskId }, select: { phaseId: true } });
    expect(task).not.toBeNull();
    expect(task?.phaseId).toBeNull();
  });
});
