// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import {
  createAgentLogEntry,
  createComment,
  deleteComment,
} from "@/modules/comments/service";
import { listAgentLog, listComments } from "@/modules/comments/queries";
import { getTaskCollab } from "@/modules/tasks/collab";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();
const marca = `ZZZCOLAB-${stamp}`;

describe.skipIf(!hasDb)("colaboración en la tarea (DB real)", () => {
  let squadId = "";
  let autorId = "";
  let mencionadoId = "";
  let ajenoId = "";
  let taskId = "";
  let projectId = "";

  beforeAll(async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-sq`, tribes: ["Platforms"] },
    });
    squadId = squad.id;
    const otro = await prisma.squad.create({
      data: { name: `${marca}-sq-otro`, tribes: ["ZZZOtra"] },
    });

    autorId = (
      await prisma.user.create({
        data: { email: `${marca}-autor@example.com`, name: "Ana Autora", squadId },
      })
    ).id;
    mencionadoId = (
      await prisma.user.create({
        data: { email: `${marca}-beto@example.com`, name: "Beto Mencionado", squadId },
      })
    ).id;
    // Fuera del alcance: se lo puede nombrar con una arroba y no se le avisa.
    ajenoId = (
      await prisma.user.create({
        data: { email: `${marca}-caro@example.com`, name: "Caro Ajena", squadId: otro.id },
      })
    ).id;

    const rm = await prisma.roadmap.create({
      data: { name: `${marca}-rm`, year: 2099, quarter: "Q1", squadId },
    });
    const pr = await prisma.project.create({
      data: { name: `${marca}-pr`, roadmapId: rm.id },
    });
    projectId = pr.id;
    const ph = await prisma.phase.create({
      data: { projectId, name: "Fase", order: 1 },
    });
    const tk = await prisma.task.create({
      data: { projectId, phaseId: ph.id, title: `${marca}-tarea` },
    });
    taskId = tk.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString:
        process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "Comment" WHERE "taskId" = $1', [taskId]);
    await c.query('DELETE FROM "Notification" WHERE "entityId" = $1', [taskId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = $1', [taskId]);
    await c.query('DELETE FROM "Task" WHERE "projectId" = $1', [projectId]);
    await c.query('DELETE FROM "Phase" WHERE "projectId" = $1', [projectId]);
    await c.query('DELETE FROM "Project" WHERE id = $1', [projectId]);
    await c.query('DELETE FROM "Roadmap" WHERE name LIKE $1', [`${marca}%`]);
    await c.query('DELETE FROM "User" WHERE email LIKE $1', [`${marca}%`]);
    await c.query('DELETE FROM "Squad" WHERE name LIKE $1', [`${marca}%`]);
    await c.end();
    await prisma.$disconnect();
  });

  it("comentar una tarea avisa a quien fue mencionado", async () => {
    await createComment(
      { kind: "task", taskId },
      { content: "Ojo con esto @Beto, lo vemos mañana." },
      autorId,
      [squadId]
    );

    const avisos = await prisma.notification.findMany({
      where: { recipientId: mencionadoId, entityId: taskId },
    });
    expect(avisos).toHaveLength(1);
    expect(avisos[0].title).toMatch(/mentioned/i);
  });

  it("no se avisa a quien no puede ver la tarea", async () => {
    /*
      El límite de visibilidad llega hasta la mención: avisarle a alguien de
      trabajo que no puede abrir no le sirve, y sí le confirma que existe.
    */
    await createComment(
      { kind: "task", taskId },
      { content: "@Caro mirá esto" },
      autorId,
      [squadId]
    );
    const avisos = await prisma.notification.findMany({
      where: { recipientId: ajenoId },
    });
    expect(avisos).toHaveLength(0);
  });

  it("se puede mencionar a alguien del alcance que no es miembro del proyecto", async () => {
    // Es el punto de haber ampliado el universo: el trabajo cruza proyectos.
    const miembros = await prisma.projectMember.count({ where: { projectId } });
    expect(miembros).toBe(0);
    const avisos = await prisma.notification.count({
      where: { recipientId: mencionadoId, entityId: taskId },
    });
    expect(avisos).toBeGreaterThan(0);
  });

  it("una entrada de bitácora no avisa a nadie", async () => {
    const antes = await prisma.notification.count({ where: { entityId: taskId } });
    await createAgentLogEntry(
      taskId,
      "Abrí el PR [#42](https://github.com/OWNER/roadmap-it/pull/42) con el " +
        "cambio de esquema. Elegí índice compuesto y no dos simples.",
      autorId
    );
    const despues = await prisma.notification.count({ where: { entityId: taskId } });
    expect(despues).toBe(antes);
  });

  it("la bitácora sí deja auditoría: que no interrumpa no es que no registre", async () => {
    const filas = await prisma.activityLog.count({
      where: { entityType: "Task", entityId: taskId, field: "bitacora" },
    });
    expect(filas).toBeGreaterThan(0);
  });

  it("una entrada de bitácora no se puede borrar", async () => {
    const [entrada] = await listAgentLog(taskId);
    await expect(deleteComment(entrada.id, autorId)).rejects.toThrow(
      /not deleted/i
    );
    // Y sigue ahí: el rechazo no puede ser cosmético.
    expect(await listAgentLog(taskId)).toHaveLength(1);
  });

  it("un comentario sí se puede borrar", async () => {
    const creado = await createComment(
      { kind: "task", taskId },
      { content: "Este me lo llevo." },
      autorId,
      [squadId]
    );
    await deleteComment(creado.id, autorId);
    const quedan = await listComments({ taskId });
    expect(quedan.some((c) => c.id === creado.id)).toBe(false);
  });

  it("la conversación y la bitácora no se mezclan", async () => {
    /*
      Son dos solapas porque responden preguntas distintas. Si una consulta
      devolviera lo de la otra, la separación sería sólo visual.
    */
    const conversacion = await listComments({ taskId });
    const bitacora = await listAgentLog(taskId);
    expect(conversacion.length).toBeGreaterThan(0);
    expect(bitacora.length).toBeGreaterThan(0);
    const ids = new Set(conversacion.map((c) => c.id));
    expect(bitacora.every((e) => !ids.has(e.id))).toBe(true);
  });

  it("el panel recibe las cinco solapas cargadas", async () => {
    const collab = await getTaskCollab(taskId);
    expect(collab.comments.length).toBeGreaterThan(0);
    expect(collab.agentLog).toHaveLength(1);
    expect(collab.activity.length).toBeGreaterThan(0);
    expect(collab.links).toEqual([]);
    expect(collab.subtasks).toEqual([]);
  });
});
