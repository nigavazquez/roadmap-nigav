// @vitest-environment node
import "dotenv/config";
import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { deleteProject } from "@/modules/projects/service";
import { deleteRoadmap } from "@/modules/roadmaps/service";
import { listTasksPaged, listTasksForBoard } from "@/modules/tasks/queries";
import { listProjects } from "@/modules/projects/queries";
import { getBacklogSummary } from "@/modules/capacity/queries";
import { ensureSquad } from "../helpers/fixtures";

/**
 * `onDelete: Cascade` lo ejecuta Postgres al borrar la fila. Como acá borrar se
 * convierte en marcar, la cascada nunca corría: el proyecto desaparecía de su
 * listado y sus tareas seguían en el tablero, sus riesgos en el panel y sus
 * horas contando en la capacidad del sprint.
 *
 * Las comprobaciones van contra las funciones que usan las pantallas, no contra
 * la columna `deletedAt`. Lo que importa no es que el campo esté escrito sino
 * que el trabajo deje de aparecer donde se lo mira.
 */
const marca = () => `ZZZCASC-${Date.now()}-${Math.floor(process.hrtime()[1] / 1000)}`;
const creados: { squad: string; roadmap: string; project: string }[] = [];

async function escenario(m: string) {
  const squad = await ensureSquad(`${m}-sq`);
  const roadmap = await prisma.roadmap.create({
    data: { name: `${m}-rm`, year: 2096, quarter: "Q1", squadId: squad.id, status: "DRAFT" },
  });
  const project = await prisma.project.create({
    data: { roadmapId: roadmap.id, name: `${m}-pr` },
  });
  const phase = await prisma.phase.create({
    data: { projectId: project.id, name: `${m}-fase`, order: 1 },
  });
  const task = await prisma.task.create({
    data: {
      projectId: project.id, phaseId: phase.id, title: `${m}-task`,
      status: "NOT_STARTED", priority: "MEDIUM", estimatedHours: 40,
    },
  });
  const subtask = await prisma.task.create({
    data: {
      projectId: project.id, parentId: task.id, title: `${m}-subtask`,
      status: "NOT_STARTED", priority: "MEDIUM",
    },
  });
  const risk = await prisma.risk.create({
    data: {
      projectId: project.id, title: `${m}-riesgo`,
      probability: "MEDIUM", impact: "MEDIUM", level: "MEDIUM",
    },
  });
  const milestone = await prisma.milestone.create({
    data: { projectId: project.id, name: `${m}-hito`, targetDate: new Date("2096-03-01") },
  });
  creados.push({ squad: squad.id, roadmap: roadmap.id, project: project.id });
  return { squad, roadmap, project, phase, task, subtask, risk, milestone };
}

afterEach(async () => {
  for (const c of creados.splice(0)) {
    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', c.project);
    for (const t of ["Risk", "Milestone", "Blocker", "Kpi", "Comment", "Phase"]) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "projectId" = $1`, c.project);
    }
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', c.project);
    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', c.roadmap);
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', c.squad);
  }
});

describe("borrar un proyecto se lleva su trabajo", () => {
  it("el trabajo deja de aparecer donde se lo mira", async () => {
    const m = marca();
    const e = await escenario(m);
    await deleteProject(e.project.id, null);

    expect((await listTasksPaged({ q: `${m}-task` } as never)).total).toBe(0);
    const tablero = await listTasksForBoard({ squadIds: [e.squad.id], sprint: "all" } as never);
    expect(tablero.filter((t: { title: string }) => t.title.startsWith(m))).toHaveLength(0);

    // Lo que más duele: las horas de un proyecto borrado seguían pesando en la
    // planificación del período.
    const backlog = await getBacklogSummary([e.squad.id]);
    expect(backlog.estimatedHours).toBe(0);
    expect(backlog.taskCount).toBe(0);
  });

  it("arrastra fases, riesgos, hitos y el subárbol de tareas", async () => {
    const m = marca();
    const e = await escenario(m);
    await deleteProject(e.project.id, null);

    expect(await prisma.phase.findFirst({ where: { id: e.phase.id } })).toBeNull();
    expect(await prisma.risk.findFirst({ where: { id: e.risk.id } })).toBeNull();
    expect(await prisma.milestone.findFirst({ where: { id: e.milestone.id } })).toBeNull();
    expect(await prisma.task.findFirst({ where: { id: e.task.id } })).toBeNull();
    // La subtarea cuelga de la tarea, no del proyecto: llega por recursión.
    expect(await prisma.task.findFirst({ where: { id: e.subtask.id } })).toBeNull();
  });
});

describe("borrar un roadmap se lleva sus proyectos", () => {
  it("ni el proyecto ni su trabajo quedan sueltos", async () => {
    const m = marca();
    const e = await escenario(m);
    await deleteRoadmap(e.roadmap.id, null);

    const proyectos = await listProjects({});
    expect(proyectos.filter((p: { name: string }) => p.name.startsWith(m))).toHaveLength(0);
    expect((await listTasksPaged({ q: `${m}-task` } as never)).total).toBe(0);
    expect(await prisma.risk.findFirst({ where: { id: e.risk.id } })).toBeNull();
  });
});

describe("la marca de tiempo distingue quién borró qué", () => {
  it("lo que ya estaba borrado conserva su propia fecha", async () => {
    const m = marca();
    const e = await escenario(m);

    // Alguien borra la tarea hoy; el proyecto se borra después.
    await prisma.task.delete({ where: { id: e.task.id } });
    const antes = await prisma.task.findFirstOrThrow({
      where: { id: e.task.id, deletedAt: { not: null } },
      select: { deletedAt: true },
    });

    await new Promise((r) => setTimeout(r, 5));
    await deleteProject(e.project.id, null);

    const despues = await prisma.task.findFirstOrThrow({
      where: { id: e.task.id, deletedAt: { not: null } },
      select: { deletedAt: true },
    });
    /*
      Si la cascada pisara la fecha, restaurar el proyecto devolvería también la
      tarea que alguien había borrado por su cuenta. La fecha propia es lo que
      permite distinguir las dos decisiones.
    */
    expect(despues.deletedAt?.getTime()).toBe(antes.deletedAt?.getTime());
  });
});

describe("la cascada baja también por lo que ya estaba eliminado", () => {
  it("rescata las tareas de un proyecto que se borró antes del arreglo", async () => {
    /*
      Reproduce lo que pasó en producción. El proyecto se borró ocho minutos
      antes de que la cascada estuviera desplegada, así que sus tareas quedaron
      vivas. Al borrar el roadmap después, la cascada se topaba con el proyecto
      ya eliminado, lo salteaba —bien— y además dejaba de bajar por él —mal—, con
      lo cual la tarea seguía apareciendo en el listado y en el tablero.
    */
    const m = marca();
    const e = await escenario(m);

    // El proyecto queda eliminado sin que su trabajo lo acompañe: es el estado
    // exacto que dejaba el código viejo.
    const antes = new Date(Date.now() - 60_000);
    await prisma.$executeRawUnsafe(
      'UPDATE "Project" SET "deletedAt" = $1 WHERE id = $2',
      antes,
      e.project.id
    );
    expect((await listTasksPaged({ q: `${m}-task` } as never)).total).toBe(1);

    await deleteRoadmap(e.roadmap.id, null);

    expect((await listTasksPaged({ q: `${m}-task` } as never)).total).toBe(0);
    expect(await prisma.task.findFirst({ where: { id: e.subtask.id } })).toBeNull();
    expect(await prisma.phase.findFirst({ where: { id: e.phase.id } })).toBeNull();

    // Y el proyecto conserva su fecha propia: no se la pisó al pasar por él.
    const pr = await prisma.project.findFirstOrThrow({
      where: { id: e.project.id, deletedAt: { not: null } },
      select: { deletedAt: true },
    });
    expect(pr.deletedAt?.getTime()).toBe(antes.getTime());
  });
});
