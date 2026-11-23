// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createPhase } from "@/modules/phases/service";
import { createTask, updateTask } from "@/modules/tasks/service";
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

describe.skipIf(!hasDb)("horas · propagación a fase y proyecto (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let phaseId = "";
  let parentId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-hours", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: {
        name: `ZZZTEST-H-${stamp}`,
        year: 2098,
        quarter: "Q4",
        squadId,
        status: "DRAFT",
      },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-HP-${stamp}` },
    });
    projectId = pr.id;
    const ph = await createPhase(projectId, { name: "Fase de prueba" }, null);
    phaseId = ph.id;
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
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Phase','Task','Project') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  const phaseHours = async () => {
    const ph = await prisma.phase.findFirstOrThrow({ where: { id: phaseId } });
    return {
      estimated:
        ph.derivedEstimatedHours == null ? null : Number(ph.derivedEstimatedHours),
      estimatedCount: ph.estimatedCount,
      taskCount: ph.taskCount,
    };
  };

  it("suma las horas de las subtareas y las muestra en la fase", async () => {
    const parent = await createTask(
      input({ projectId, phaseId, title: "Padre sin estimación" }),
      [],
      null
    );
    parentId = parent.id;
    await createTask(
      input({ projectId, phaseId, parentId, title: "Hija A", estimatedHours: 6 }),
      [],
      null
    );
    await createTask(
      input({ projectId, phaseId, parentId, title: "Hija B", estimatedHours: 4 }),
      [],
      null
    );

    // Esto es lo que ADO no hace: el total agregado del trabajo de la fase.
    expect((await phaseHours()).estimated).toBe(10);
  });

  it("no cuenta dos veces al padre que además tiene estimación propia", async () => {
    // 20 h propias contra 10 h desglosadas: gana la mayor, no la suma (30).
    await updateTask(
      parentId,
      input({ projectId, phaseId, title: "Padre con estimación", estimatedHours: 20 }),
      [],
      null
    );
    expect((await phaseHours()).estimated).toBe(20);
  });

  it("si el desglose supera al padre, manda el desglose", async () => {
    await createTask(
      input({ projectId, phaseId, parentId, title: "Hija C", estimatedHours: 30 }),
      [],
      null
    );
    expect((await phaseHours()).estimated).toBe(40);
  });

  it("reporta la cobertura para no mentir por omisión", async () => {
    await createTask(
      input({ projectId, phaseId, title: "Suelta sin estimar" }),
      [],
      null
    );
    const h = await phaseHours();
    expect(h.taskCount).toBe(5);
    // El padre y las 3 hijas tienen horas; la suelta no.
    expect(h.estimatedCount).toBe(4);
  });

  it("propaga el total al proyecto", async () => {
    const pr = await prisma.project.findFirstOrThrow({ where: { id: projectId } });
    expect(Number(pr.derivedEstimatedHours)).toBe(40);
  });
});
