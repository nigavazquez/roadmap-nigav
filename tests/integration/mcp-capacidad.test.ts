// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { TOOLS } from "../../mcp/tools";

/**
 * La herramienta `capacity` y la escritura de tareas con tamaño, contra la base
 * de verdad: en modo por horas responde lo de siempre, en modo por atención
 * agrega las métricas, y omitir el tamaño no lo borra.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZMCPCAP-${Date.now()}`;
const ACTOR = `${marca.toLowerCase()}@example.com`;
const DAY = 86_400_000;

const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la tool ${name}`);
  return tool.run(args) as Promise<never>;
};

type Capacity = {
  capacityModel: string;
  wipLimit: number;
  sprints: Array<{
    id: string;
    totalDemand: number;
    totalAvailable: number;
    people: Array<{ email: string; demandHours: number; semaphore: string | null }>;
    attention: null | { wip: number | null; sizes: Record<string, number> };
  }>;
};

describe.skipIf(!hasDb)("MCP · capacidad por atención (DB real)", () => {
  const ids = { squads: [] as string[], roadmaps: [] as string[], projects: [] as string[] };
  let horas = "", atencion = "", sprintId = "", userId = "", taskId = "";

  const armar = async (suf: string, capacityModel: "HOURS" | "ATTENTION") => {
    const sq = await prisma.squad.create({
      data: { name: `${marca}-${suf}`, tribes: ["ZZZTribuCap"], capacityModel },
    });
    const rm = await prisma.roadmap.create({
      data: { name: `${marca}-${suf}`, year: 2099, quarter: "Q4", squadId: sq.id, status: "IN_PROGRESS" },
    });
    const pr = await prisma.project.create({
      data: { roadmapId: rm.id, name: `${marca}-${suf}`, key: `${suf}${String(Date.now()).slice(-4)}` },
    });
    const ph = await prisma.phase.create({ data: { projectId: pr.id, name: `${marca}-${suf}` } });
    ids.squads.push(sq.id); ids.roadmaps.push(rm.id); ids.projects.push(pr.id);
    return { squadId: sq.id, projectId: pr.id, phaseId: ph.id };
  };

  beforeAll(async () => {
    const now = new Date();
    sprintId = (
      await prisma.sprint.create({
        data: {
          name: `${marca} 1`, year: 2099, number: 160,
          startDate: new Date(now.getTime() - 2 * DAY), endDate: new Date(now.getTime() + 10 * DAY),
        },
      })
    ).id;
    const h = await armar("H", "HOURS");
    const a = await armar("A", "ATTENTION");
    horas = h.squadId;
    atencion = a.squadId;
    userId = (
      await prisma.user.create({ data: { email: ACTOR, name: "ZZZ MCP", role: "ADMIN", squadId: horas } })
    ).id;
    for (const p of [h, a]) {
      const t = await prisma.task.create({
        data: {
          projectId: p.projectId, phaseId: p.phaseId, title: `${marca}-t`, status: "IN_PROGRESS",
          estimatedHours: 8, size: "M", workKind: "BUILD", sprintId, sprintPinned: true,
          assignees: { create: { userId, isOwner: true } },
        },
      });
      if (p === a) taskId = t.id;
    }
    process.env.ROADMAP_MCP_USER = ACTOR;
  });

  afterAll(async () => {
    delete process.env.ROADMAP_MCP_SQUAD;
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" = 'Task'
         AND "entityId" IN (SELECT id FROM "Task" WHERE "projectId" = ANY($1))`,
      [ids.projects]
    );
    await c.query('DELETE FROM "Sprint" WHERE id = $1', [sprintId]);
    await c.query('DELETE FROM "Task" WHERE "projectId" = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "Phase" WHERE "projectId" = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "Project" WHERE id = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "Roadmap" WHERE id = ANY($1)', [ids.roadmaps]);
    await c.query('DELETE FROM "User" WHERE id = $1', [userId]);
    await c.query('DELETE FROM "Squad" WHERE id = ANY($1)', [ids.squads]);
    await c.end();
    await prisma.$disconnect();
  });

  it("en modo por horas responde lo de siempre, con el modelo y sin métricas de atención", async () => {
    process.env.ROADMAP_MCP_SQUAD = horas;
    const r = (await run("capacity")) as Capacity;
    expect(r.capacityModel).toBe("HOURS");
    const s = r.sprints.find((x) => x.id === sprintId);
    expect(s?.totalDemand).toBe(8);
    expect(s?.people[0]).toMatchObject({ email: ACTOR, demandHours: 8, semaphore: null });
    expect(s?.attention).toBeNull();
  });

  it("en modo por atención agrega WIP y tamaños, sin quitar los campos de horas", async () => {
    process.env.ROADMAP_MCP_SQUAD = atencion;
    const r = (await run("capacity")) as Capacity;
    expect(r.capacityModel).toBe("ATTENTION");
    expect(r.wipLimit).toBe(3);
    const s = r.sprints.find((x) => x.id === sprintId);
    expect(s?.totalDemand).toBe(8);
    expect(s?.attention?.wip).toBe(1);
    expect(s?.attention?.sizes).toEqual({ S: 0, M: 1, L: 0 });
  });

  it("editar sin mandar tamaño ni tipo de trabajo los conserva; null los borra", async () => {
    process.env.ROADMAP_MCP_SQUAD = atencion;
    await run("update_task", { taskId, title: `${marca}-renombrada` });
    let t = (await run("get_task", { taskId })) as { size: string | null; workKind: string | null };
    expect(t.size).toBe("M");
    expect(t.workKind).toBe("BUILD");

    await run("update_task", { taskId, size: null, workKind: "KTLO" });
    t = (await run("get_task", { taskId })) as { size: string | null; workKind: string | null };
    expect(t.size).toBeNull();
    expect(t.workKind).toBe("KTLO");
  });
});
