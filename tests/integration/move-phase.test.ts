// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createPhase, movePhaseToProject } from "@/modules/phases/service";
import { ensureSquad } from "../helpers/fixtures";

/**
 * Una fase termina en el proyecto equivocado más seguido de lo que parece, y
 * hasta ahora la única salida era recrearla a mano.
 *
 * Lo que estas pruebas fijan no es que la columna cambie —eso es trivial— sino
 * que el trabajo se mude con ella. Una tarea guarda su proyecto **además** de su
 * fase: mover sólo la fase deja tareas apuntando a un proyecto distinto del de
 * su propia fase, invisibles en el listado nuevo y fantasmas en el viejo.
 */
const marca = `ZZZMOVE-${Date.now()}`;
let squadId = "";
let roadmapId = "";
let origenId = "";
let destinoId = "";
let otroRoadmapId = "";
let ajenoId = "";

beforeAll(async () => {
  const sq = await ensureSquad(`${marca}-sq`);
  squadId = sq.id;
  const rm = await prisma.roadmap.create({
    data: { name: `${marca}-rm`, year: 2098, quarter: "Q1", squadId, status: "DRAFT" },
  });
  roadmapId = rm.id;
  origenId = (await prisma.project.create({
    data: { roadmapId, name: `${marca}-origen` },
  })).id;
  destinoId = (await prisma.project.create({
    data: { roadmapId, name: `${marca}-destino` },
  })).id;

  const rm2 = await prisma.roadmap.create({
    data: { name: `${marca}-rm2`, year: 2098, quarter: "Q3", squadId, status: "DRAFT" },
  });
  otroRoadmapId = rm2.id;
  ajenoId = (await prisma.project.create({
    data: { roadmapId: otroRoadmapId, name: `${marca}-ajeno` },
  })).id;
});

afterAll(async () => {
  for (const pid of [origenId, destinoId, ajenoId]) {
    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', pid);
    await prisma.$executeRawUnsafe('DELETE FROM "Phase" WHERE "projectId" = $1', pid);
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pid);
  }
  await prisma.$executeRawUnsafe(
    'DELETE FROM "ActivityLog" WHERE "entityType" = $1 AND "newValue" LIKE $2',
    "Phase", `${marca}%`
  );
  for (const rid of [roadmapId, otroRoadmapId]) {
    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', rid);
  }
  await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', squadId);
});

describe("mover una fase a otro proyecto", () => {
  it("una fase vacía se muda y conserva su identidad", async () => {
    const fase = await createPhase(
      origenId,
      { name: `${marca}-vacía`, description: "Su descripción" },
      null
    );

    const res = await movePhaseToProject(fase.id, destinoId, null);
    expect(res.movedTasks).toBe(0);

    const despues = await prisma.phase.findFirstOrThrow({ where: { id: fase.id } });
    // El mismo id y la misma descripción: no se recreó.
    expect(despues.projectId).toBe(destinoId);
    expect(despues.description).toBe("Su descripción");
  });

  it("el trabajo se muda con la fase, incluido el subárbol", async () => {
    const fase = await createPhase(origenId, { name: `${marca}-con-trabajo` }, null);
    const padre = await prisma.task.create({
      data: {
        projectId: origenId, phaseId: fase.id, title: `${marca}-padre`,
        status: "NOT_STARTED", priority: "MEDIUM", estimatedHours: 10,
      },
    });
    // La subtarea sin fase propia es el caso que se escapa si se mueve por fase:
    // hereda la del padre pero puede no tenerla escrita.
    const hija = await prisma.task.create({
      data: {
        projectId: origenId, parentId: padre.id, title: `${marca}-hija`,
        status: "NOT_STARTED", priority: "MEDIUM", estimatedHours: 5,
      },
    });

    const res = await movePhaseToProject(fase.id, destinoId, null);
    expect(res.movedTasks).toBe(2);

    for (const id of [padre.id, hija.id]) {
      const t = await prisma.task.findFirstOrThrow({ where: { id } });
      expect(t.projectId).toBe(destinoId);
    }

    // Y no queda ninguna tarea cuyo proyecto discrepe del de su fase.
    const incoherentes = await prisma.task.findMany({
      where: { phaseId: fase.id, projectId: { not: destinoId } },
      select: { id: true },
    });
    expect(incoherentes).toHaveLength(0);
  });

  it("las horas se van del proyecto de origen y llegan al de destino", async () => {
    const fase = await createPhase(origenId, { name: `${marca}-horas` }, null);
    await prisma.task.create({
      data: {
        projectId: origenId, phaseId: fase.id, title: `${marca}-tarea-horas`,
        status: "NOT_STARTED", priority: "MEDIUM", estimatedHours: 40,
      },
    });

    const antes = await prisma.project.findFirstOrThrow({ where: { id: destinoId } });
    await movePhaseToProject(fase.id, destinoId, null);
    const despues = await prisma.project.findFirstOrThrow({ where: { id: destinoId } });

    expect(Number(despues.derivedEstimatedHours ?? 0)).toBe(
      Number(antes.derivedEstimatedHours ?? 0) + 40
    );
  });

  it("no cruza de roadmap, porque eso cambiaría de dueño el trabajo", async () => {
    const fase = await createPhase(origenId, { name: `${marca}-no-cruza` }, null);
    await expect(movePhaseToProject(fase.id, ajenoId, null)).rejects.toThrow(
      /same roadmap/i
    );
    const sigue = await prisma.phase.findFirstOrThrow({ where: { id: fase.id } });
    expect(sigue.projectId).toBe(origenId);
  });

  it("no acepta mover una fase al proyecto en el que ya está", async () => {
    const fase = await createPhase(origenId, { name: `${marca}-misma` }, null);
    await expect(movePhaseToProject(fase.id, origenId, null)).rejects.toThrow(/already/i);
  });

  it("queda constancia de quién la movió y de dónde a dónde", async () => {
    const fase = await createPhase(origenId, { name: `${marca}-auditada` }, null);
    await movePhaseToProject(fase.id, destinoId, null);

    const log = await prisma.activityLog.findFirst({
      where: { entityType: "Phase", entityId: fase.id, field: "projectId" },
    });
    expect(log?.oldValue).toBe(`${marca}-origen`);
    expect(log?.newValue).toBe(`${marca}-destino`);
  });
});
