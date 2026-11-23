// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createPhase } from "@/modules/phases/service";
import { createTask, setTaskStatus } from "@/modules/tasks/service";
import type { TaskFormInput } from "@/modules/tasks/schema";
import { toDateInputValue } from "@/lib/dates";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

/**
 * "YYYY-MM-DD" de hace n días, en la zona en que el sistema lee las fechas.
 *
 * En horario argentino y no con `toISOString`, que da el día UTC: de 21 a 24
 * en Argentina ya es el día siguiente en UTC, y el test fallaba todas las
 * noches —el CI incluido— comparando contra `ymd`, que sí lee en Argentina.
 */
function hace(dias: number): string {
  return toDateInputValue(new Date(Date.now() - dias * 24 * 3600 * 1000));
}

describe.skipIf(!hasDb)("un hecho con su día declarado (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let phaseId = "";

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-hecho", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-H-${stamp}`, year: 2093, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-HP-${stamp}` },
    });
    projectId = pr.id;
    phaseId = (await createPhase(projectId, { name: "Fase" }, null)).id;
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

  /** Una tarea nueva por caso: cada uno prueba un ciclo entero, sin herencia. */
  async function nuevaTarea(titulo: string): Promise<string> {
    const input: TaskFormInput = {
      projectId,
      phaseId,
      title: `${titulo} ${stamp}`,
      status: "NOT_STARTED",
      priority: "MEDIUM",
    };
    return (await createTask(input, [], null)).id;
  }

  const task = (id: string) => prisma.task.findFirstOrThrow({ where: { id } });
  const ymd = (d: Date | null) =>
    d ? new Date(d.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10) : null;

  it("sin día declarado sella con el reloj, como siempre", async () => {
    const id = await nuevaTarea("Sin día");
    await setTaskStatus(id, "IN_PROGRESS", null);
    const t = await task(id);
    expect(ymd(t.actualStart)).toBe(hace(0));

    const entrada = await prisma.activityLog.findFirstOrThrow({
      where: { entityType: "Task", entityId: id, action: "STATUS_CHANGE" },
      orderBy: { createdAt: "desc" },
    });
    // No hubo demora entre el hecho y su registro: nada que aclarar.
    expect(entrada.occurredOn).toBeNull();
  });

  it("un arranque que ocurrió en el pasado se sella en ese día", async () => {
    const id = await nuevaTarea("Arranque viejo");
    await setTaskStatus(id, "IN_PROGRESS", null, hace(20));
    expect(ymd((await task(id)).actualStart)).toBe(hace(20));
  });

  it("un cierre que ocurrió en el pasado se sella en ese día y deriva las horas del tramo real", async () => {
    const id = await nuevaTarea("Ciclo viejo");
    await setTaskStatus(id, "IN_PROGRESS", null, hace(20));
    await setTaskStatus(id, "COMPLETED", null, hace(18));
    const t = await task(id);
    expect(ymd(t.actualEnd)).toBe(hace(18));
    expect(t.progress).toBe(100);
    // Dos días de tramo, no los veinte que pasaron hasta hoy: la derivación
    // mira el tramo declarado y no la fecha de carga.
    expect(Number(t.spentHours)).toBeGreaterThan(0);
    expect(Number(t.spentHours)).toBeLessThanOrEqual(24);
  });

  it("el historial guarda el día del hecho además del de su registro", async () => {
    const id = await nuevaTarea("Con historia");
    await setTaskStatus(id, "IN_PROGRESS", null, hace(10));
    const entrada = await prisma.activityLog.findFirstOrThrow({
      where: { entityType: "Task", entityId: id, action: "STATUS_CHANGE" },
      orderBy: { createdAt: "desc" },
    });
    expect(ymd(entrada.occurredOn)).toBe(hace(10));
    expect(ymd(entrada.createdAt)).toBe(hace(0));
  });

  it("un día futuro se rechaza y no toca ninguna fecha", async () => {
    const id = await nuevaTarea("Futuro");
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    await expect(
      setTaskStatus(id, "IN_PROGRESS", null, manana.toISOString().slice(0, 10))
    ).rejects.toThrow(/future/i);
    const t = await task(id);
    expect(t.actualStart).toBeNull();
    expect(t.status).toBe("NOT_STARTED");
  });

  it("cerrar antes del inicio real se rechaza: una tarea no termina antes de empezar", async () => {
    const id = await nuevaTarea("Al revés");
    await setTaskStatus(id, "IN_PROGRESS", null, hace(10));
    await expect(
      setTaskStatus(id, "COMPLETED", null, hace(15))
    ).rejects.toThrow(/before it begins/i);
    const t = await task(id);
    expect(t.actualEnd).toBeNull();
    expect(t.status).toBe("IN_PROGRESS");
  });

  it("un día con forma inválida se rechaza", async () => {
    const id = await nuevaTarea("Forma rara");
    await expect(
      setTaskStatus(id, "IN_PROGRESS", null, "no-es-una-fecha")
    ).rejects.toThrow(/valid date/i);
    expect((await task(id)).actualStart).toBeNull();
  });

  it("un reinicio declarado no reescribe cuándo arrancó de verdad", async () => {
    const id = await nuevaTarea("Reinicio");
    await setTaskStatus(id, "IN_PROGRESS", null, hace(30));
    await setTaskStatus(id, "NOT_STARTED", null);
    await setTaskStatus(id, "IN_PROGRESS", null, hace(5));
    expect(ymd((await task(id)).actualStart)).toBe(hace(30));
  });
});
