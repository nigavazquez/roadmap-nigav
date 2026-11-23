// @vitest-environment node
import "dotenv/config";
import { ensureSquad } from "../helpers/fixtures";
import { afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import {
  createProject,
  deleteProject,
  updateProject,
} from "@/modules/projects/service";
import { getProject } from "@/modules/projects/queries";
import type { ProjectFormInput } from "@/modules/projects/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe.skipIf(!hasDb)("projects · integración (DB real)", () => {
  let roadmapId = "";
  let projectId = "";
  let ownerId = "";
  let createdOwner = false;
  let squadId = "";

  const baseInput = (): ProjectFormInput =>
    ({
      roadmapId,
      name: `ZZZTEST-PRJ-${stamp}`,
      status: "IN_PROGRESS",
      priority: "HIGH",
      ownerId: ownerId || undefined,
    }) as ProjectFormInput;

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    if (projectId) {
      await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [projectId]);
      await c.query('DELETE FROM "ProjectMember" WHERE "projectId"=$1', [
        projectId,
      ]);
      await c.query(
        'DELETE FROM "ActivityLog" WHERE "entityType"=$1 AND "entityId"=$2',
        ["Project", projectId]
      );
      await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    }
    if (roadmapId) {
      await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    }
    if (squadId) {
      await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    }
    if (createdOwner && ownerId) {
      await c.query('DELETE FROM "User" WHERE id=$1', [ownerId]);
    }
    await c.end();
    await prisma.$disconnect();
  });

  it("crea el proyecto y suma al responsable como líder", async () => {
    const sq = await ensureSquad("TEST-SQUAD-projects", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: {
        name: `ZZZTEST-RM-${stamp}`,
        year: 2099,
        quarter: "Q2",
        squadId: sq.id,
        status: "DRAFT",
      },
    });
    roadmapId = rm.id;

    const existing = await prisma.user.findFirst({ where: { isActive: true } });
    if (existing) {
      ownerId = existing.id;
    } else {
      const u = await prisma.user.create({
        data: { email: `zzztest-${stamp}@example.com`, name: "Test User" },
      });
      ownerId = u.id;
      createdOwner = true;
    }

    const project = await createProject(baseInput(), ownerId);
    projectId = project.id;
    expect(project.name).toBe(`ZZZTEST-PRJ-${stamp}`);

    const detail = await getProject(projectId);
    // El responsable queda en el equipo. Sin rol: la membresía ya no habilita.
    expect(detail?.members.some((m) => m.userId === ownerId)).toBe(true);
  });

  it("bloquea completar con tareas críticas abiertas y permite el bypass admin", async () => {
    // Tarea crítica abierta.
    await prisma.task.create({
      data: {
        projectId,
        title: "Tarea crítica de prueba",
        priority: "CRITICAL",
        status: "NOT_STARTED",
      },
    });

    // Sin bypass: debe fallar.
    await expect(
      updateProject(projectId, { ...baseInput(), status: "COMPLETED" }, ownerId, {
        bypassCriticalCheck: false,
      })
    ).rejects.toThrow(/critical/i);

    // Con bypass (admin): debe completar.
    const done = await updateProject(
      projectId,
      { ...baseInput(), status: "COMPLETED" },
      ownerId,
      { bypassCriticalCheck: true }
    );
    expect(done.status).toBe("COMPLETED");
  });

  it("elimina (soft) y lo excluye de las lecturas", async () => {
    await deleteProject(projectId, ownerId);
    expect(await getProject(projectId)).toBeNull();

    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    const res = await c.query('SELECT "deletedAt" FROM "Project" WHERE id=$1', [
      projectId,
    ]);
    await c.end();
    expect(res.rows[0]?.deletedAt).not.toBeNull();
  });
});
