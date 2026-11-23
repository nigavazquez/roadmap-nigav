// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createProject, updateProject } from "@/modules/projects/service";
import { listProjects } from "@/modules/projects/queries";
import { projectFormSchema } from "@/modules/projects/schema";
import { toProjectFormValues } from "@/modules/projects/form-values";
import { commitPeriodCode, parseCommitPeriod } from "@/lib/business";

/**
 * Período de compromiso del proyecto.
 *
 * Lo que se cuida es la independencia: el período no se valida contra las
 * fechas, y editar cualquier otro campo —que manda el formulario entero— no
 * lo borra.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZCOMMIT-${Date.now()}`;

describe.skipIf(!hasDb)("período de compromiso (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  const proyectos: string[] = [];

  const form = (extra: Record<string, unknown>) =>
    projectFormSchema.parse({
      roadmapId,
      name: `${marca}-${proyectos.length}`,
      key: `ZC${proyectos.length}${String(Date.now()).slice(-4)}`,
      status: "NOT_STARTED",
      priority: "MEDIUM",
      ...extra,
    });

  const codigo = async (id: string) => {
    const p = await prisma.project.findFirstOrThrow({ where: { id } });
    return p.commitKind && p.commitStart
      ? commitPeriodCode(p.commitKind, p.commitStart)
      : null;
  };

  beforeAll(async () => {
    const sq = await prisma.squad.create({
      data: { name: `${marca}-sq`, tribes: ["Product"] },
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
    await c.query('DELETE FROM "ProjectMember" WHERE "projectId" = ANY($1)', [proyectos]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [proyectos]);
    await c.query('DELETE FROM "Project" WHERE id = ANY($1)', [proyectos]);
    await c.query('DELETE FROM "Roadmap" WHERE id = $1', [roadmapId]);
    await c.query('DELETE FROM "Squad" WHERE id = $1', [squadId]);
    await c.end();
    await prisma.$disconnect();
  });

  it("se guarda aunque la fecha fin caiga en otro año", async () => {
    const p = await createProject(
      form({ commitPeriod: "2026-q4", plannedEnd: "2027-06-30" }),
      null
    );
    proyectos.push(p.id);
    expect(await codigo(p.id)).toBe("2026-Q4");
    const guardado = await prisma.project.findFirstOrThrow({ where: { id: p.id } });
    expect(guardado.commitEnd).toEqual(parseCommitPeriod("2026-Q4")!.end);
  });

  it("editar otro campo desde el formulario lo conserva", async () => {
    const id = proyectos[0];
    const antes = await prisma.project.findFirstOrThrow({ where: { id } });
    const valores = toProjectFormValues(antes);
    await updateProject(id, projectFormSchema.parse({ ...valores, name: `${marca}-renombrado` }), null);
    expect(await codigo(id)).toBe("2026-Q4");
  });

  it("vaciarlo lo borra, y queda auditado", async () => {
    const id = proyectos[0];
    const antes = await prisma.project.findFirstOrThrow({ where: { id } });
    await updateProject(
      id,
      projectFormSchema.parse({ ...toProjectFormValues(antes), commitPeriod: "" }),
      null
    );
    expect(await codigo(id)).toBeNull();
    const log = await prisma.activityLog.findFirst({
      where: { entityId: id, field: "commitKind" },
    });
    expect(log?.oldValue).toBe("QUARTER");
  });

  it("un período mal formado no pasa el esquema", () => {
    const r = projectFormSchema.safeParse({
      roadmapId,
      name: "x",
      status: "NOT_STARTED",
      priority: "MEDIUM",
      commitPeriod: "Q4 2026",
    });
    expect(r.success).toBe(false);
  });

  it("la base rechaza un período a medias", async () => {
    await expect(
      prisma.project.update({
        where: { id: proyectos[0] },
        data: { commitKind: "QUARTER" },
      })
    ).rejects.toThrow();
  });

  it("la lista filtra por trimestre y por «sin período»", async () => {
    const q1 = await createProject(form({ commitPeriod: "2027-Q1" }), null);
    proyectos.push(q1.id);
    const q4 = await createProject(form({ commitPeriod: "2026-Q4" }), null);
    proyectos.push(q4.id);

    const nombres = async (commit: string) =>
      (await listProjects({ roadmapId, commit })).map((p) => p.id).sort();

    expect(await nombres("2027-Q1")).toEqual([q1.id]);
    expect(await nombres("2026-Q4")).toEqual([q4.id]);
    expect(await nombres("none")).toEqual([proyectos[0]]);
    expect(await nombres("basura")).toHaveLength(3);
  });
});
