// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recomputeProject } from "@/modules/tasks/service";
import { ensureSquad } from "../helpers/fixtures";

/**
 * El avance y las horas se guardan, no se calculan al leerlos. La contrapartida
 * es que un arreglo en la fórmula no toca lo que ya estaba guardado: hace falta
 * poder recalcular.
 *
 * Estas pruebas ejercitan `recomputeProject`, que es lo que corre detrás del
 * botón de Configuración. No se prueba la acción porque su única lógica propia
 * es el permiso y el conteo.
 */
const marca = `ZZZRECOMP-${Date.now()}`;
let squadId = "";
let roadmapId = "";
let projectId = "";

beforeAll(async () => {
  squadId = (await ensureSquad(`${marca}-sq`)).id;
  roadmapId = (
    await prisma.roadmap.create({
      data: { name: `${marca}-rm`, year: 2096, quarter: "Q2", squadId, status: "DRAFT" },
    })
  ).id;
  projectId = (
    await prisma.project.create({ data: { roadmapId, name: `${marca}-pr` } })
  ).id;
  await prisma.task.create({
    data: {
      projectId, title: `${marca}-viva`, status: "COMPLETED",
      priority: "MEDIUM", progress: 100, estimatedHours: 12,
    },
  });
  await prisma.task.create({
    data: {
      projectId, title: `${marca}-cancelada`, status: "CANCELLED",
      priority: "MEDIUM", progress: 0, estimatedHours: 4000,
    },
  });
});

afterAll(async () => {
  await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', projectId);
  await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', projectId);
  await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', roadmapId);
  await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', squadId);
});

describe("recalcular lo guardado", () => {
  it("corrige valores viejos escritos con la fórmula anterior", async () => {
    // Se simula lo que dejó la fórmula vieja: la mitad del avance y las horas
    // de una tarea que nadie va a hacer.
    await prisma.$executeRawUnsafe(
      'UPDATE "Project" SET progress = 50, "derivedProgress" = 50, "derivedEstimatedHours" = 4012 WHERE id = $1',
      projectId
    );

    await recomputeProject(projectId);

    const p = await prisma.project.findFirstOrThrow({ where: { id: projectId } });
    expect(p.derivedProgress).toBe(100);
    expect(Number(p.derivedEstimatedHours)).toBe(12);
  });

  it("es idempotente: correrlo de nuevo no cambia nada", async () => {
    const antes = await prisma.project.findFirstOrThrow({ where: { id: projectId } });
    await recomputeProject(projectId);
    const despues = await prisma.project.findFirstOrThrow({ where: { id: projectId } });

    expect(despues.derivedProgress).toBe(antes.derivedProgress);
    expect(String(despues.derivedEstimatedHours)).toBe(
      String(antes.derivedEstimatedHours)
    );
  });

  it("respeta el avance puesto a mano", async () => {
    // `progressManual` significa que alguien decidió el número: recalcular
    // actualiza lo derivado pero no pisa esa decisión.
    await prisma.$executeRawUnsafe(
      'UPDATE "Project" SET "progressManual" = true, progress = 30 WHERE id = $1',
      projectId
    );
    await recomputeProject(projectId);

    const p = await prisma.project.findFirstOrThrow({ where: { id: projectId } });
    expect(p.progress).toBe(30);
    expect(p.derivedProgress).toBe(100);
  });
});
