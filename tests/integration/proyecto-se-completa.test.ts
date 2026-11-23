// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { recomputeProject } from "@/modules/tasks/service";

/**
 * El estado del proyecto sigue al de su trabajo.
 *
 * Un proyecto con las cuatro tareas cerradas se quedaba EN CURSO con la barra
 * al 100 %: el tablero decía dos cosas distintas del mismo proyecto.
 *
 * Los casos de acá son los bordes, que es donde una regla así se rompe: el
 * proyecto vacío, el que tiene todo cancelado, el cancelado, y la vuelta atrás.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZDONE-${Date.now()}`;

describe.skipIf(!hasDb)("el proyecto se completa con su trabajo (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  const proyectos: string[] = [];

  const nuevoProyecto = async (status = "IN_PROGRESS") => {
    const p = await prisma.project.create({
      data: {
        roadmapId,
        name: `${marca}-${proyectos.length}`,
        key: `Z${proyectos.length}${String(Date.now()).slice(-4)}`,
        status: status as "IN_PROGRESS",
      },
    });
    proyectos.push(p.id);
    return p.id;
  };
  const tarea = (projectId: string, status: string, priority = "MEDIUM") =>
    prisma.task.create({
      data: { projectId, title: `${marca}-t`, status: status as "NOT_STARTED", priority: priority as "MEDIUM" },
    });
  const estado = async (id: string) =>
    (await prisma.project.findFirst({ where: { id }, select: { status: true } }))?.status;

  beforeAll(async () => {
    const sq = await prisma.squad.create({
      data: { name: `${marca}-sq`, tribes: ["Platforms"] },
    });
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `${marca}-rm`, year: 2099, quarter: "Q3", squadId, status: "IN_PROGRESS" },
    });
    roadmapId = rm.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "Task" WHERE "projectId" = ANY($1)', [proyectos]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [proyectos]);
    await c.query('DELETE FROM "Project" WHERE id = ANY($1)', [proyectos]);
    await c.query('DELETE FROM "Roadmap" WHERE id = $1', [roadmapId]);
    await c.query('DELETE FROM "Squad" WHERE id = $1', [squadId]);
    await c.end();
    await prisma.$disconnect();
  });

  it("con todas las tareas cerradas pasa a COMPLETED", async () => {
    const id = await nuevoProyecto();
    await tarea(id, "COMPLETED");
    await tarea(id, "COMPLETED");
    await recomputeProject(id);
    expect(await estado(id)).toBe("COMPLETED");
  });

  it("y deja la transición en la auditoría, sin actor", async () => {
    const id = proyectos[proyectos.length - 1];
    const log = await prisma.activityLog.findFirst({
      where: { entityType: "Project", entityId: id, field: "status" },
    });
    expect(log?.actorId).toBeNull();
    expect(log?.newValue).toBe("COMPLETED");
  });

  it("con una tarea abierta no se completa", async () => {
    const id = await nuevoProyecto();
    await tarea(id, "COMPLETED");
    await tarea(id, "IN_PROGRESS");
    await recomputeProject(id);
    expect(await estado(id)).toBe("IN_PROGRESS");
  });

  it("si al proyecto cerrado le entra trabajo nuevo, vuelve a EN CURSO", async () => {
    const id = await nuevoProyecto();
    await tarea(id, "COMPLETED");
    await recomputeProject(id);
    expect(await estado(id)).toBe("COMPLETED");

    await tarea(id, "NOT_STARTED");
    await recomputeProject(id);
    expect(await estado(id)).toBe("IN_PROGRESS");
  });

  it("un proyecto sin tareas no se completa por vacuidad", async () => {
    const id = await nuevoProyecto();
    await recomputeProject(id);
    expect(await estado(id)).toBe("IN_PROGRESS");
  });

  it("todo cancelado tampoco es trabajo entregado", async () => {
    const id = await nuevoProyecto();
    await tarea(id, "CANCELLED");
    await tarea(id, "CANCELLED");
    await recomputeProject(id);
    expect(await estado(id)).toBe("IN_PROGRESS");
  });

  it("cancelar el proyecto es una decisión, y cerrar tareas no la revierte", async () => {
    const id = await nuevoProyecto("CANCELLED");
    await tarea(id, "COMPLETED");
    await recomputeProject(id);
    expect(await estado(id)).toBe("CANCELLED");
  });

  it("la guarda de críticas se cumple sola: no queda ninguna abierta", async () => {
    /*
      `updateProject` impide completar con críticas abiertas. Acá no se la
      invoca, y no hace falta: si todas las vivas están cerradas, la cuenta que
      esa guarda hace da cero.
    */
    const id = await nuevoProyecto();
    await tarea(id, "COMPLETED", "CRITICAL");
    await recomputeProject(id);
    expect(await estado(id)).toBe("COMPLETED");
    const criticasAbiertas = await prisma.task.count({
      where: { projectId: id, priority: "CRITICAL", status: { notIn: ["COMPLETED", "CANCELLED"] } },
    });
    expect(criticasAbiertas).toBe(0);
  });
});
