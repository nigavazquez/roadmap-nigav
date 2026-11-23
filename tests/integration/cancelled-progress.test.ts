// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recomputeProject } from "@/modules/tasks/service";
import { ensureSquad } from "../helpers/fixtures";

/**
 * Una tarea cancelada conserva el avance que tenía: es el registro de hasta
 * dónde se llegó antes de delegarla o descartarla. Lo que no puede hacer es
 * seguir contando.
 *
 * Pasó de verdad: un proyecto con ocho tareas terminadas y dos canceladas a
 * mitad de camino se quedaba en 81 % para siempre, aunque no quedara nada por
 * hacer. Otro mostraba 25 % estando terminado.
 */
const marca = `ZZZCANC-${Date.now()}`;
let squadId = "";
let roadmapId = "";
let projectId = "";

const tarea = (title: string, status: string, progress: number, dueDate?: string) =>
  prisma.task.create({
    data: {
      projectId,
      title: `${marca}-${title}`,
      status: status as never,
      priority: "MEDIUM",
      progress,
      estimatedHours: 8,
      ...(dueDate ? { dueDate: new Date(`${dueDate}T00:00:00-03:00`) } : {}),
    },
  });

beforeAll(async () => {
  squadId = (await ensureSquad(`${marca}-sq`)).id;
  roadmapId = (
    await prisma.roadmap.create({
      data: { name: `${marca}-rm`, year: 2097, quarter: "Q1", squadId, status: "DRAFT" },
    })
  ).id;
  projectId = (
    await prisma.project.create({ data: { roadmapId, name: `${marca}-pr` } })
  ).id;
});

afterAll(async () => {
  await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', projectId);
  await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', projectId);
  await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', roadmapId);
  await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', squadId);
});

const avance = async () =>
  (await prisma.project.findFirstOrThrow({ where: { id: projectId } })).progress;

describe("lo cancelado no congela el avance", () => {
  it("un proyecto con todo lo vivo terminado llega al 100 %", async () => {
    await tarea("hecha-1", "COMPLETED", 100);
    await tarea("hecha-2", "COMPLETED", 100);
    // Delegada a otro squad a mitad de camino: conserva su 40 %.
    await tarea("delegada", "CANCELLED", 40);

    await recomputeProject(projectId);
    expect(await avance()).toBe(100);
  });

  it("la cancelada conserva su propio avance: es el registro de hasta dónde se llegó", async () => {
    const t = await prisma.task.findFirstOrThrow({
      where: { title: `${marca}-delegada` },
    });
    expect(t.progress).toBe(40);
  });

  it("el promedio se calcula sobre lo vivo, no sobre el total", async () => {
    await tarea("a-medias", "IN_PROGRESS", 50);
    await recomputeProject(projectId);
    // Vivas: 100, 100, 50 → 83. Con la cancelada adentro daría 72.
    expect(await avance()).toBe(83);
  });

  it("una cancelada no estira la línea de tiempo del proyecto", async () => {
    /*
      Es la otra mitad del mismo problema: una tarea que nadie va a hacer
      empujaba la fecha fin derivada del proyecto meses hacia adelante.
    */
    await tarea("viva-corta", "IN_PROGRESS", 0, "2097-02-01");
    await tarea("cancelada-larga", "CANCELLED", 0, "2097-11-30");
    await recomputeProject(projectId);

    const p = await prisma.project.findFirstOrThrow({ where: { id: projectId } });
    expect(p.derivedEnd?.toISOString().slice(0, 10)).toBe("2097-02-01");
  });

  it("si todo está cancelado el avance es cero, no un promedio de fantasmas", async () => {
    const solo = await prisma.project.create({
      data: { roadmapId, name: `${marca}-pr-vacio` },
    });
    await prisma.task.create({
      data: {
        projectId: solo.id, title: `${marca}-sola`, status: "CANCELLED",
        priority: "MEDIUM", progress: 70,
      },
    });
    await recomputeProject(solo.id);

    const p = await prisma.project.findFirstOrThrow({ where: { id: solo.id } });
    expect(p.progress).toBe(0);

    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', solo.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', solo.id);
  });
});
