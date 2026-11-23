// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { listAllUsers } from "@/modules/users/queries";
import {
  DeletedUserConflictError,
  createInvitedUser,
  deleteUser,
  restoreUser,
  setUserName,
} from "@/modules/users/service";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

/** Prefijo `ZZZ` como el resto de las pruebas contra base real. */
const CORREO = `zzzrestaurar-${stamp}@example.com`;
const VIVA = `zzzrestaurar-viva-${stamp}@example.com`;

/*
  El caso que lo motivó: un correo cargado con el nombre de otra persona,
  inactivado y borrado. Restaurar tiene que dejarlo como debió quedar, sin una
  segunda fila y sin perder lo que esa fila ya tenía colgado.
*/
describe.skipIf(!hasDb)("restaurar a una persona borrada (DB real)", () => {
  let userId = "";
  let vivaId = "";
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let commentId = "";

  beforeAll(async () => {
    const squad = await prisma.squad.create({
      data: { name: `ZZZRESTAURAR-${stamp}`, tribes: ["Platforms"], isActive: true },
      select: { id: true },
    });
    squadId = squad.id;

    const user = await prisma.user.create({
      data: {
        email: CORREO,
        name: "ZZZ Nombre equivocado",
        role: "DEVELOPER",
        isActive: false,
        isPlaceholder: true,
      },
      select: { id: true },
    });
    userId = user.id;

    const viva = await prisma.user.create({
      data: { email: VIVA, name: "ZZZ Viva", role: "DEVELOPER" },
      select: { id: true },
    });
    vivaId = viva.id;

    const roadmap = await prisma.roadmap.create({
      data: {
        name: `ZZZRESTAURAR-${stamp}`,
        year: 2099,
        quarter: "Q1",
        squadId,
        ownerId: vivaId,
      },
      select: { id: true },
    });
    roadmapId = roadmap.id;
    const project = await prisma.project.create({
      data: {
        name: `ZZZRESTAURAR-${stamp}`,
        roadmapId,
        ownerId: vivaId,
      },
      select: { id: true },
    });
    projectId = project.id;

    const comentario = await prisma.comment.create({
      data: { projectId, authorId: userId, content: `zzzrestaurar-${stamp}` },
      select: { id: true },
    });
    commentId = comentario.id;

    await deleteUser(userId, null);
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
    await del('DELETE FROM "Comment" WHERE "projectId"=$1', [projectId]);
    await del('DELETE FROM "ProjectMember" WHERE "projectId"=$1', [projectId]);
    await del('DELETE FROM "Project" WHERE id=$1', [projectId]);
    await del('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    await del('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [
      [userId, vivaId, projectId, roadmapId],
    ]);
    await del('DELETE FROM "User" WHERE id = ANY($1)', [[userId, vivaId]]);
    await del('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.end();
    await prisma.$disconnect();
  });

  it("el alta sobre un borrado dice a quién pertenece, en vez de crearlo", async () => {
    const error = await createInvitedUser(
      { email: CORREO, name: "ZZZ Correcto", role: "DEVELOPER", projects: [] },
      null
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(DeletedUserConflictError);
    expect((error as DeletedUserConflictError).deletedName).toBe(
      "ZZZ Nombre equivocado"
    );
    expect((error as DeletedUserConflictError).deletedAt).toBeInstanceOf(Date);
  });

  it("restaurar un correo que no está borrado falla", async () => {
    await expect(
      restoreUser(
        { email: VIVA, name: "otro", role: "DEVELOPER", projects: [] },
        null
      )
    ).rejects.toThrow("There is no deleted person with that email.");
  });

  it("restaura con los datos del formulario, activa, sin otra fila y con su historial", async () => {
    await restoreUser(
      {
        email: CORREO.toUpperCase(),
        name: "  ZZZ Correcto  ",
        role: "TECHNICAL_LEAD",
        squadId,
        projects: [projectId, projectId],
      },
      vivaId
    );

    const user = await prisma.user.findFirst({
      where: { id: userId },
      select: {
        name: true,
        role: true,
        squadId: true,
        isActive: true,
        isPlaceholder: true,
        deletedAt: true,
      },
    });
    expect(user).toEqual({
      name: "ZZZ Correcto",
      role: "TECHNICAL_LEAD",
      squadId,
      isActive: true,
      isPlaceholder: true,
      deletedAt: null,
    });

    expect(await prisma.user.count({ where: { email: CORREO } })).toBe(1);
    expect((await listAllUsers()).some((u) => u.id === userId)).toBe(true);
    expect(
      await prisma.projectMember.count({ where: { userId, projectId } })
    ).toBe(1);

    const c = await prisma.comment.findFirst({
      where: { id: commentId },
      select: { authorId: true },
    });
    expect(c?.authorId).toBe(userId);
  });

  it("la restauración queda auditada, con rol y squad en renglones propios", async () => {
    const log = await prisma.activityLog.findMany({
      where: { entityType: "User", entityId: userId, actorId: vivaId },
      select: { action: true, field: true, oldValue: true, newValue: true },
    });
    expect(log).toEqual(
      expect.arrayContaining([
        {
          action: "RESTORE",
          field: "deletedAt",
          oldValue: "ZZZ Nombre equivocado",
          newValue: "ZZZ Correcto",
        },
        {
          action: "UPDATE",
          field: "role",
          oldValue: "DEVELOPER",
          newValue: "TECHNICAL_LEAD",
        },
        { action: "UPDATE", field: "squadId", oldValue: null, newValue: squadId },
      ])
    );
  });

  it("sin nombre en el formulario conserva el que tenía", async () => {
    await deleteUser(userId, null);
    await restoreUser(
      { email: CORREO, name: "", role: "TECHNICAL_LEAD", squadId, projects: [] },
      null
    );
    const user = await prisma.user.findFirst({
      where: { id: userId },
      select: { name: true },
    });
    expect(user?.name).toBe("ZZZ Correcto");
  });

  describe("corregir el nombre", () => {
    it("cambia y queda auditado con ambos valores", async () => {
      await setUserName(userId, "  ZZZ Otro nombre ", vivaId);
      const user = await prisma.user.findFirst({
        where: { id: userId },
        select: { name: true },
      });
      expect(user?.name).toBe("ZZZ Otro nombre");

      const entrada = await prisma.activityLog.findFirst({
        where: { entityId: userId, field: "name" },
        select: { action: true, oldValue: true, newValue: true },
      });
      expect(entrada).toEqual({
        action: "UPDATE",
        oldValue: "ZZZ Correcto",
        newValue: "ZZZ Otro nombre",
      });
    });

    it("rechaza el vacío y no lo cambia", async () => {
      await expect(setUserName(userId, "   ", null)).rejects.toThrow(
        "The name cannot be empty."
      );
      const user = await prisma.user.findFirst({
        where: { id: userId },
        select: { name: true },
      });
      expect(user?.name).toBe("ZZZ Otro nombre");
    });
  });
});
