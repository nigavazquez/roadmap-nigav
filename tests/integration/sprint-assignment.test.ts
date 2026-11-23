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

describe.skipIf(!hasDb)("asignación de sprint (DB real)", () => {
  let squadId = "";
  let otroSquadId = "";
  let roadmapId = "";
  let otroRoadmapId = "";
  let projectId = "";
  let phaseId = "";
  let s17 = "";
  let s18 = "";
  const taskIds: string[] = [];

  const base = (over: Partial<TaskFormInput> = {}): TaskFormInput => ({
    projectId,
    phaseId,
    title: "Tarea",
    status: "NOT_STARTED",
    priority: "MEDIUM",
    ...over,
  });

  const nueva = async (over: Partial<TaskFormInput> = {}) => {
    const t = await createTask(base(over), [], null);
    taskIds.push(t.id);
    return t.id;
  };

  const leer = (id: string) => prisma.task.findFirstOrThrow({ where: { id } });

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-sprint", []);
    squadId = sq.id;
    const otro = await ensureSquad("TEST-SQUAD-sprint-ajeno", []);
    otroSquadId = otro.id;

    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-S-${stamp}`, year: 2091, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const rm2 = await prisma.roadmap.create({
      data: { name: `ZZZTEST-S2-${stamp}`, year: 2091, quarter: "Q4", squadId: otroSquadId, status: "DRAFT" },
    });
    otroRoadmapId = rm2.id;

    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-SP-${stamp}` },
    });
    projectId = pr.id;
    phaseId = (await createPhase(projectId, { name: "Fase" }, null)).id;

    // La unicidad de sprint ahora es global por (año, número): hay que limpiar el
    // año antes de crear, o una corrida previa lo bloquea.
    await prisma.$executeRawUnsafe('DELETE FROM "Sprint" WHERE year = $1', 2091);
    const mk = (number: number, start: string, end: string) =>
      prisma.sprint.create({
        data: {
          name: `ZZZ Sprint ${number} · 2091`,
          year: 2091,
          number,
          startDate: new Date(`${start}T00:00:00-03:00`),
          endDate: new Date(`${end}T00:00:00-03:00`),
        },
      });
    s17 = (await mk(17, "2091-08-17", "2091-08-28")).id;
    s18 = (await mk(18, "2091-08-31", "2091-09-11")).id;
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
    // Los sprints ya no cuelgan de un squad: se limpian por año, que es lo que
    // este test usa como espacio propio.
    await c.query('DELETE FROM "Sprint" WHERE year = 2091');
    await c.query('DELETE FROM "Roadmap" WHERE id = ANY($1)', [[roadmapId, otroRoadmapId]]);
    await c.query('DELETE FROM "Squad" WHERE id = ANY($1)', [[squadId, otroSquadId]]);
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Task','Project','Phase') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  it("la fecha fin pone el sprint, sin que nadie lo elija", async () => {
    const id = await nueva({ dueDate: "2091-08-20" });
    const t = await leer(id);
    expect(t.sprintId).toBe(s17);
    expect(t.sprintPinned).toBe(false);
  });

  it("sin fecha fin queda en el backlog, no en un sprint al azar", async () => {
    const t = await leer(await nueva());
    expect(t.sprintId).toBeNull();
    expect(t.sprintPinned).toBe(false);
  });

  it("una fecha fuera de todo sprint también es backlog", async () => {
    const t = await leer(await nueva({ dueDate: "2091-08-29" }));
    expect(t.sprintId).toBeNull();
  });

  it("mover la fecha fin mueve la tarea de sprint", async () => {
    const id = await nueva({ dueDate: "2091-08-20" });
    await updateTask(id, base({ dueDate: "2091-09-02" }), [], null);
    const t = await leer(id);
    expect(t.sprintId).toBe(s18);
    expect(t.sprintPinned).toBe(false);
  });

  it("elegir un sprint a mano lo fija: las fechas dejan de moverlo", async () => {
    const id = await nueva({ dueDate: "2091-08-20" });
    // La fecha (20/08) cae en s17 y el pin dice s18: tiene que ganar el pin.
    await updateTask(id, base({ dueDate: "2091-08-20", sprintId: s18 }), [], null);
    const t = await leer(id);
    expect(t.sprintId).toBe(s18);
    expect(t.sprintPinned).toBe(true);
  });

  it("volver a automático devuelve el control a las fechas", async () => {
    const id = await nueva({ dueDate: "2091-08-20", sprintId: s18 });
    expect((await leer(id)).sprintPinned).toBe(true);
    await updateTask(id, base({ dueDate: "2091-08-20" }), [], null);
    const t = await leer(id);
    expect(t.sprintId).toBe(s17);
    expect(t.sprintPinned).toBe(false);
  });

  it("no acepta un sprint que no existe", async () => {
    await expect(
      nueva({ dueDate: "2091-08-20", sprintId: "clzzzzzzzzzzzzzzzzzzzzzzz" })
    ).rejects.toThrow(/does not exist/i);
  });

  it("el calendario es compartido: tareas de squads distintos caen en el mismo sprint", async () => {
    /*
      Antes cada squad tenía su propio Sprint 17 con las mismas fechas, y la
      derivación se acotaba por squad para que una tarea no cayera en el de otro.
      Ahora el sprint es del área: que dos squads compartan el 17 es el punto, y
      es lo que permite mirar un período y ver todo lo que pasa en él.
    */
    const mia = await leer(await nueva({ dueDate: "2091-08-20" }));

    const prAjeno = await prisma.project.create({
      data: { roadmapId: otroRoadmapId, name: `ZZZTEST-SP-AJENO-${stamp}` },
    });
    const phAjena = await createPhase(prAjeno.id, { name: "Fase" }, null);
    const ajena = await createTask(
      {
        projectId: prAjeno.id,
        phaseId: phAjena.id,
        title: "Tarea de otro squad",
        status: "NOT_STARTED",
        priority: "MEDIUM",
        dueDate: "2091-08-20",
      } as TaskFormInput,
      [],
      null
    );

    const leida = await prisma.task.findFirstOrThrow({ where: { id: ajena.id } });
    expect(leida.sprintId).toBe(mia.sprintId);
    expect(leida.sprintId).toBe(s17);

    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', prAjeno.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Phase" WHERE "projectId" = $1', prAjeno.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', prAjeno.id);
  });
});
