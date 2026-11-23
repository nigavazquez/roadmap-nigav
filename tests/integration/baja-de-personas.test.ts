// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { listAllUsers, listOrphanWorkFor } from "@/modules/users/queries";
import {
  StaleInventoryError,
  deactivateUser,
  deleteUser,
  reactivateUser,
} from "@/modules/users/service";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

/** Prefijo `ZZZ` como el resto de las pruebas contra base real. */
const SE_VA = `zzzbaja-va-${stamp}@example.com`;
const SE_QUEDA = `zzzbaja-queda-${stamp}@example.com`;

describe.skipIf(!hasDb)("baja de personas (DB real)", () => {
  let vaId = "";
  let quedaId = "";
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let taskId = "";
  let blockerId = "";
  let kpiId = "";
  let sprintId = "";

  beforeAll(async () => {
    const squad = await prisma.squad.create({
      data: { name: `ZZZBAJA-${stamp}`, tribes: ["Platforms"], isActive: true },
      select: { id: true },
    });
    squadId = squad.id;

    const [va, queda] = await Promise.all([
      prisma.user.create({
        data: { email: SE_VA, name: "ZZZ Se va", role: "DEVELOPER", squadId },
        select: { id: true },
      }),
      prisma.user.create({
        data: { email: SE_QUEDA, name: "ZZZ Se queda", role: "DEVELOPER", squadId },
        select: { id: true },
      }),
    ]);
    vaId = va.id;
    quedaId = queda.id;

    const roadmap = await prisma.roadmap.create({
      data: {
        name: `ZZZBAJA rm ${stamp}`,
        year: 2026,
        quarter: "Q3",
        squadId,
        ownerId: vaId,
      },
      select: { id: true },
    });
    roadmapId = roadmap.id;

    const project = await prisma.project.create({
      data: {
        name: `ZZZBAJA proy ${stamp}`,
        roadmapId,
        ownerId: vaId,
        members: { create: { userId: vaId } },
      },
      select: { id: true },
    });
    projectId = project.id;

    // Una tarea abierta y otra terminada: sólo la primera es trabajo vigente.
    const [abierta, cerrada] = await Promise.all([
      prisma.task.create({
        data: {
          projectId,
          title: "ZZZBAJA abierta",
          status: "IN_PROGRESS",
          assignees: { create: { userId: vaId, isOwner: true } },
        },
        select: { id: true },
      }),
      prisma.task.create({
        data: {
          projectId,
          title: "ZZZBAJA cerrada",
          status: "COMPLETED",
          assignees: { create: { userId: vaId, isOwner: true } },
        },
        select: { id: true },
      }),
    ]);
    taskId = abierta.id;
    void cerrada;

    const blocker = await prisma.blocker.create({
      data: { projectId, description: "ZZZBAJA bloqueo", ownerId: vaId },
      select: { id: true },
    });
    blockerId = blocker.id;

    const kpi = await prisma.kpi.create({
      data: { projectId, name: "ZZZBAJA kpi", ownerId: vaId },
      select: { id: true },
    });
    kpiId = kpi.id;

    // Un sprint abierto (termina en el futuro) con horas declaradas.
    const enUnMes = new Date(Date.now() + 30 * 86_400_000);
    const sprint = await prisma.sprint.create({
      data: {
        name: `ZZZBAJA sprint ${stamp}`,
        year: 2999,
        number: (stamp % 900) + 1,
        startDate: new Date(),
        endDate: enUnMes,
      },
      select: { id: true },
    });
    sprintId = sprint.id;

    await prisma.sprintCapacity.create({
      data: { sprintId, userId: vaId, availableHours: 40 },
    });
    await prisma.mcpCredential.create({
      data: {
        userId: vaId,
        label: "ZZZBAJA cred",
        tokenHash: `zzzbaja-${stamp}`,
        hint: "abcd",
      },
    });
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
    const del = (sql: string, params: unknown[]) => c.query(sql, params);
    await del('DELETE FROM "SprintCapacity" WHERE "sprintId"=$1', [sprintId]);
    await del('DELETE FROM "Sprint" WHERE id=$1', [sprintId]);
    await del('DELETE FROM "McpCredential" WHERE "userId" = ANY($1)', [
      [vaId, quedaId],
    ]);
    await del('DELETE FROM "Kpi" WHERE "projectId"=$1', [projectId]);
    await del('DELETE FROM "Blocker" WHERE "projectId"=$1', [projectId]);
    await del(
      'DELETE FROM "TaskAssignee" WHERE "taskId" IN (SELECT id FROM "Task" WHERE "projectId"=$1)',
      [projectId]
    );
    await del('DELETE FROM "Task" WHERE "projectId"=$1', [projectId]);
    await del('DELETE FROM "ProjectMember" WHERE "projectId"=$1', [projectId]);
    await del('DELETE FROM "Project" WHERE id=$1', [projectId]);
    await del('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    await del('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [
      [vaId, quedaId, projectId, roadmapId],
    ]);
    await del('DELETE FROM "User" WHERE id = ANY($1)', [[vaId, quedaId]]);
    await del('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.end();
    await prisma.$disconnect();
  });

  // --- Inventario ---------------------------------------------------------

  it("el inventario trae el trabajo vigente de cada categoría", async () => {
    const work = await listOrphanWorkFor(vaId);
    const kinds = work.items.map((i) => `${i.kind}:${i.id}`);

    expect(kinds).toContain(`project:${projectId}`);
    expect(kinds).toContain(`roadmap:${roadmapId}`);
    expect(kinds).toContain(`task:${taskId}`);
    expect(kinds).toContain(`blocker:${blockerId}`);
    expect(kinds).toContain(`kpi:${kpiId}`);

    expect(work.auto.credentials).toBe(1);
    expect(work.auto.capacities).toBe(1);
    expect(work.auto.memberships).toBe(1);
  });

  it("la tarea terminada no entra: el corte es el trabajo vigente", async () => {
    const work = await listOrphanWorkFor(vaId);
    const tareas = work.items.filter((i) => i.kind === "task");
    expect(tareas).toHaveLength(1);
    expect(tareas[0].id).toBe(taskId);
  });

  it("una tarea eliminada tampoco entra, aunque siga asignada", async () => {
    const extra = await prisma.task.create({
      data: {
        projectId,
        title: "ZZZBAJA borrada",
        status: "IN_PROGRESS",
        assignees: { create: { userId: vaId, isOwner: true } },
      },
      select: { id: true },
    });
    await prisma.task.delete({ where: { id: extra.id } });

    const work = await listOrphanWorkFor(vaId);
    expect(work.items.map((i) => i.id)).not.toContain(extra.id);
  });

  it("sin trabajo encima el inventario viene vacío", async () => {
    const work = await listOrphanWorkFor(quedaId);
    expect(work.items).toHaveLength(0);
    expect(work.auto).toEqual({
      credentials: 0,
      capacities: 0,
      memberships: 0,
    });
  });

  it("la huella no depende del orden de lectura", async () => {
    const a = await listOrphanWorkFor(vaId);
    const b = await listOrphanWorkFor(vaId);
    expect(a.fingerprint).toBe(b.fingerprint);
  });

  // --- La baja ------------------------------------------------------------

  it("rechaza el plan cuando el inventario quedó viejo", async () => {
    const work = await listOrphanWorkFor(vaId);
    await expect(
      deactivateUser(
        vaId,
        { fingerprint: `${work.fingerprint}-viejo`, reassign: {} },
        null
      )
    ).rejects.toBeInstanceOf(StaleInventoryError);

    const row = await prisma.user.findUnique({
      where: { id: vaId },
      select: { isActive: true },
    });
    expect(row?.isActive).toBe(true);
  });

  it("no deja aplicar a medias: si algo falla, no se mueve nada", async () => {
    const work = await listOrphanWorkFor(vaId);
    /*
      Se reasigna a alguien que no existe. La transacción tiene que volver
      atrás: la persona sigue activa y el proyecto sigue siendo suyo.
    */
    await expect(
      deactivateUser(
        vaId,
        {
          fingerprint: work.fingerprint,
          reassign: { [`project:${projectId}`]: "clzzzzzzzzzzzzzzzzzzzzzzz" },
        },
        null
      )
    ).rejects.toThrow();

    const [user, project] = await Promise.all([
      prisma.user.findUnique({
        where: { id: vaId },
        select: { isActive: true },
      }),
      prisma.project.findUnique({
        where: { id: projectId },
        select: { ownerId: true },
      }),
    ]);
    expect(user?.isActive).toBe(true);
    expect(project?.ownerId).toBe(vaId);
  });

  it("aplica el plan completo y da de baja", async () => {
    const work = await listOrphanWorkFor(vaId);
    const reassign: Record<string, string | null> = {};
    for (const item of work.items) {
      // El KPI queda sin responsable a propósito: dejarlo así es una respuesta.
      reassign[`${item.kind}:${item.id}`] =
        item.kind === "kpi" ? null : quedaId;
    }

    await deactivateUser(vaId, { fingerprint: work.fingerprint, reassign }, null);

    const [user, project, roadmap, blocker, kpi, asignaciones] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: vaId },
          select: { isActive: true },
        }),
        prisma.project.findUnique({
          where: { id: projectId },
          select: { ownerId: true },
        }),
        prisma.roadmap.findUnique({
          where: { id: roadmapId },
          select: { ownerId: true },
        }),
        prisma.blocker.findUnique({
          where: { id: blockerId },
          select: { ownerId: true },
        }),
        prisma.kpi.findUnique({
          where: { id: kpiId },
          select: { ownerId: true },
        }),
        prisma.taskAssignee.findMany({
          where: { taskId },
          select: { userId: true, isOwner: true },
        }),
      ]);

    expect(user?.isActive).toBe(false);
    expect(project?.ownerId).toBe(quedaId);
    expect(roadmap?.ownerId).toBe(quedaId);
    expect(blocker?.ownerId).toBe(quedaId);
    expect(kpi?.ownerId).toBeNull();

    // La responsabilidad viaja con la fila, no se pierde por el camino.
    expect(asignaciones).toEqual([{ userId: quedaId, isOwner: true }]);
  });

  it("lo que no es una decisión se resolvió solo", async () => {
    const [creds, caps, miembros] = await Promise.all([
      prisma.mcpCredential.count({ where: { userId: vaId } }),
      prisma.sprintCapacity.count({ where: { userId: vaId } }),
      prisma.projectMember.count({ where: { userId: vaId } }),
    ]);
    expect(creds).toBe(0);
    expect(caps).toBe(0);
    expect(miembros).toBe(0);
  });

  it("la baja queda como un solo renglón de auditoría", async () => {
    const bajas = await prisma.activityLog.findMany({
      where: { entityType: "User", entityId: vaId, field: "baja" },
      select: { newValue: true },
    });
    expect(bajas).toHaveLength(1);
    expect(Number(bajas[0].newValue)).toBeGreaterThan(0);
  });

  it("reactivar no le devuelve el trabajo", async () => {
    await reactivateUser(vaId, null);

    const [user, project, miembros] = await Promise.all([
      prisma.user.findUnique({
        where: { id: vaId },
        select: { isActive: true },
      }),
      prisma.project.findUnique({
        where: { id: projectId },
        select: { ownerId: true },
      }),
      prisma.projectMember.count({ where: { userId: vaId } }),
    ]);

    expect(user?.isActive).toBe(true);
    expect(project?.ownerId).toBe(quedaId);
    expect(miembros).toBe(0);
  });

  describe("borrar del padrón", () => {
    it("sale de la lista y de los selectores, pero su trabajo sigue siendo suyo", async () => {
      // Un comentario suyo, para comprobar que el rastro no se toca.
      const comentario = await prisma.comment.create({
        data: { projectId, authorId: vaId, content: `zzzbaja-${stamp}` },
      });

      await deleteUser(vaId, null);

      /*
        Sale del padrón. Se comprueba contra `listAllUsers`, que es la consulta
        que arma la pantalla, y con un `findFirst`: la extensión filtra las
        lecturas de `User`, pero NO `findUnique` —Prisma sólo admite campos
        únicos en su `where`—, así que buscar por ahí seguiría encontrándola.
      */
      const padron = await listAllUsers();
      expect(padron.some((u) => u.id === vaId)).toBe(false);
      expect(
        await prisma.user.findFirst({ where: { id: vaId }, select: { id: true } })
      ).toBeNull();

      // Pero la fila sigue ahí, y el comentario sigue apuntando a ella.
      const c = await prisma.comment.findFirst({
        where: { id: comentario.id },
        select: { authorId: true },
      });
      expect(c?.authorId).toBe(vaId);
    });

    it("el correo no se libera: un alta con el mismo correo es la misma persona", async () => {
      // El único de `User.email` no es parcial, a propósito: liberarlo partiría
      // el historial en dos personas que son la misma.
      await expect(
        prisma.user.create({ data: { email: SE_VA, name: "otro" } })
      ).rejects.toThrow();
    });
  });
});
