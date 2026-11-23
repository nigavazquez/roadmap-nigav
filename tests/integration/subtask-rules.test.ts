// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import {
  MAX_DEPTH,
  MAX_SUBTASKS,
  createTask,
  progressFromChildren,
  setTaskStatus,
  updateTask,
} from "@/modules/tasks/service";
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

describe("progressFromChildren (puro)", () => {
  it("cuenta cerradas sobre el total", () => {
    expect(
      progressFromChildren([{ status: "COMPLETED" }, { status: "IN_PROGRESS" }])
    ).toBe(50);
  });

  it("deja las canceladas fuera del denominador", () => {
    // 2 cerradas de 3 vivas (la cuarta está cancelada) = 67 %.
    expect(
      progressFromChildren([
        { status: "COMPLETED" },
        { status: "COMPLETED" },
        { status: "IN_PROGRESS" },
        { status: "CANCELLED" },
      ])
    ).toBe(67);
  });

  it("si están todas canceladas no hay nada que medir", () => {
    expect(progressFromChildren([{ status: "CANCELLED" }])).toBe(0);
  });

  it("sin hijas devuelve null: el avance lo decide el estado propio", () => {
    expect(progressFromChildren([])).toBeNull();
  });

  it("no importa el avance individual de la hija, sólo si está cerrada", () => {
    // Una subtarea al 90 % pero abierta no aporta nada.
    expect(progressFromChildren([{ status: "IN_REVIEW" }])).toBe(0);
  });
});

describe.skipIf(!hasDb)("reglas de subtareas (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let parentId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-sub", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-S-${stamp}`, year: 2095, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-SP-${stamp}` },
    });
    projectId = pr.id;
    const p = await createTask(input({ projectId, title: "Padre" }), [], null);
    parentId = p.id;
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
      await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    }
    if (roadmapId) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    if (squadId) await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Task','Project') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  it("la subtarea es el último nivel: no admite subtareas propias", async () => {
    expect(MAX_DEPTH).toBe(1);
    const hija = await createTask(
      input({ projectId, parentId, title: "Hija" }),
      [],
      null
    );
    await expect(
      createTask(input({ projectId, parentId: hija.id, title: "Nieta" }), [], null)
    ).rejects.toThrow(/last level/);
  });

  it(`no deja pasar de ${MAX_SUBTASKS} subtareas`, async () => {
    // Ya hay 1 de la prueba anterior; se completan hasta el tope.
    for (let i = 2; i <= MAX_SUBTASKS; i += 1) {
      await createTask(input({ projectId, parentId, title: `Hija ${i}` }), [], null);
    }
    expect(await prisma.task.count({ where: { parentId } })).toBe(MAX_SUBTASKS);

    await expect(
      createTask(input({ projectId, parentId, title: "Una de más" }), [], null)
    ).rejects.toThrow(new RegExp(`at most ${MAX_SUBTASKS}`));
  });

  it("mover una tarea arrastra su subárbol y no puede pasarse de nivel", async () => {
    // `parentId` tiene hijas: colgarlo de otra raíz dejaría a esas hijas en el
    // nivel 2, que no existe.
    const otra = await createTask(
      input({ projectId, phaseId: undefined, title: "Otra raíz" }),
      [],
      null
    );
    await expect(
      updateTask(
        parentId,
        input({ projectId, title: "Padre", parentId: otra.id }),
        [],
        null
      )
    ).rejects.toThrow(/cannot become a subtask/);
  });

  it("el avance del padre sube al cerrar subtareas, no al avanzarlas", async () => {
    const hijas = await prisma.task.findMany({
      where: { parentId },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    const total = hijas.length;
    const pct = (cerradas: number, vivas: number) =>
      Math.round((cerradas / vivas) * 100);

    await setTaskStatus(hijas[0].id, "COMPLETED", null);
    const p1 = await prisma.task.findFirstOrThrow({ where: { id: parentId } });
    expect(p1.progress).toBe(pct(1, total)); // 1 cerrada de todas

    // Poner otra "en revisión" no mueve el avance: no está cerrada.
    await setTaskStatus(hijas[1].id, "IN_REVIEW", null);
    const p2 = await prisma.task.findFirstOrThrow({ where: { id: parentId } });
    expect(p2.progress).toBe(pct(1, total));

    // Cancelarla sí lo mueve: sale del denominador.
    await setTaskStatus(hijas[1].id, "CANCELLED", null);
    const p3 = await prisma.task.findFirstOrThrow({ where: { id: parentId } });
    expect(p3.progress).toBe(pct(1, total - 1));
    expect(p3.progress).toBeGreaterThan(p1.progress);
  });
});

describe.skipIf(!hasDb)("herencia de fase (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let phaseA = "";
  let phaseB = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-phase", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-PH-${stamp}`, year: 2094, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-PHP-${stamp}` },
    });
    projectId = pr.id;
    const a = await prisma.phase.create({ data: { projectId, name: "Fase A", order: 0 } });
    const b = await prisma.phase.create({ data: { projectId, name: "Fase B", order: 1 } });
    phaseA = a.id;
    phaseB = b.id;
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

  it("la subtarea toma la fase del padre, aunque le manden otra", async () => {
    const padre = await createTask(
      input({ projectId, phaseId: phaseA, title: "Padre en A" }),
      [],
      null
    );
    // Se manda phaseB a propósito: el dominio la ignora y usa la del padre.
    const hija = await createTask(
      input({ projectId, parentId: padre.id, phaseId: phaseB, title: "Hija" }),
      [],
      null
    );
    expect(hija.phaseId).toBe(phaseA);
  });

  it("al mover el padre de fase, la subtarea sigue heredando", async () => {
    const padre = await createTask(
      input({ projectId, phaseId: phaseA, title: "Padre a mover" }),
      [],
      null
    );
    const hija = await createTask(
      input({ projectId, parentId: padre.id, title: "Hija que sigue" }),
      [],
      null
    );
    await updateTask(
      hija.id,
      input({ projectId, parentId: padre.id, title: "Hija que sigue" }),
      [],
      null
    );
    const after = await prisma.task.findFirstOrThrow({ where: { id: hija.id } });
    expect(after.phaseId).toBe(phaseA);
  });
});
