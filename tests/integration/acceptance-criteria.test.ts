// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createTask, setAcceptanceCriterion } from "@/modules/tasks/service";
import { parseChecklist } from "@/lib/markdown";
import type { TaskFormInput } from "@/modules/tasks/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

/** Tal como están escritos los criterios reales del tablero: viñetas comunes. */
const CRITERIA = [
  "- DAG en Airflow que extrae de NetSuite",
  "- Tabla en BigQuery con los campos acordados",
  "- Frecuencia de actualización definida",
].join("\n");

describe.skipIf(!hasDb)("criterios de aceptación (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let taskId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-ac", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-AC-${stamp}`, year: 2096, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-ACP-${stamp}` },
    });
    projectId = pr.id;
    const input: TaskFormInput = {
      projectId,
      title: "Tarea con criterios",
      status: "NOT_STARTED",
      priority: "MEDIUM",
      acceptanceCriteria: CRITERIA,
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

  const criteria = async () => {
    const t = await prisma.task.findFirstOrThrow({ where: { id: taskId } });
    return parseChecklist(t.acceptanceCriteria ?? "");
  };

  it("las viñetas cargadas se leen como criterios sin cumplir", async () => {
    const items = await criteria();
    expect(items).toHaveLength(3);
    expect(items.every((i) => !i.checked)).toBe(true);
  });

  it("tildar un criterio lo persiste sin tocar los otros", async () => {
    const text = await setAcceptanceCriterion(taskId, 1, true, null);
    // Devuelve el texto guardado, que es lo que la pantalla necesita para no
    // quedarse con el estado viejo.
    expect(text).toContain("- [x] Tabla en BigQuery");
    const items = await criteria();
    expect(items.map((i) => i.checked)).toEqual([false, true, false]);
    expect(items[1].text).toBe("Tabla en BigQuery con los campos acordados");
  });

  it("destildar vuelve atrás", async () => {
    await setAcceptanceCriterion(taskId, 1, false, null);
    expect((await criteria()).every((i) => !i.checked)).toBe(true);
  });

  it("volver a tildar lo ya tildado no es un error", async () => {
    // Es lo que pasa con dos pestañas abiertas o un doble click: el texto no
    // cambia, pero el criterio existe y el estado pedido es el que quedó.
    await setAcceptanceCriterion(taskId, 2, true, null);
    const again = await setAcceptanceCriterion(taskId, 2, true, null);
    expect(again).toContain("- [x] Frecuencia de actualización definida");
    expect((await criteria())[2].checked).toBe(true);
    await setAcceptanceCriterion(taskId, 2, false, null);
  });

  it("un índice inexistente sí falla, y lo dice", async () => {
    await expect(setAcceptanceCriterion(taskId, 99, true, null)).rejects.toThrow(
      /no longer exists/
    );
  });

  it("deja rastro en el historial de quién cumplió qué", async () => {
    await setAcceptanceCriterion(taskId, 0, true, null);
    const logs = await prisma.activityLog.findMany({
      where: { entityType: "Task", entityId: taskId, field: "acceptanceCriteria" },
      orderBy: { createdAt: "desc" },
      take: 1,
    });
    expect(logs[0]?.newValue).toContain("cumplido: DAG en Airflow");
  });
});
