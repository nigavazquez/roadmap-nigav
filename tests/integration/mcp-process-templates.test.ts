// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { saveTemplate } from "@/modules/process-templates/service";
import { TOOLS } from "../../mcp/tools";
import type { TemplateNodeInput } from "@/modules/process-templates/validation";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();
const tag = `ZZZMCPTPL-${stamp}`;
const TRIBU = `${tag}-TRIBU`;
const AJENA = `${tag}-AJENA`;
const ADMIN = `zzz-mcptpl-admin-${stamp}@example.com`;
const LEAD = `zzz-mcptpl-lead-${stamp}@example.com`;

const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la tool ${name}`);
  return tool.run(args) as Promise<never>;
};

async function como<T>(email: string, fn: () => Promise<T>): Promise<T> {
  const antes = process.env.ROADMAP_MCP_USER;
  process.env.ROADMAP_MCP_USER = email;
  try {
    return await fn();
  } finally {
    process.env.ROADMAP_MCP_USER = antes;
  }
}

const NODOS: TemplateNodeInput[] = [
  { key: "sc", kind: "PHASE", parentKey: null, name: "SUPPLY CHAIN" },
  { key: "eop", kind: "TASK", parentKey: "sc", name: "EOP", durationDays: 50 },
  { key: "log", kind: "PHASE", parentKey: null, name: "LOGISTICS" },
  {
    key: "eta",
    kind: "TASK",
    parentKey: "log",
    name: "ETA",
    perDestination: true,
    dependsOn: ["eop"],
    destinations: [
      { destination: "ARG", applies: true, durationDays: 75 },
      { destination: "MEX", applies: true, durationDays: 55 },
      { destination: "COL", applies: true, durationDays: 66 },
    ],
  },
];

const ids: Record<string, string> = {};

describe.skipIf(!hasDb)("procesos por el servidor MCP (DB real)", () => {
  beforeAll(async () => {
    const squad = await prisma.squad.create({
      data: { name: `${tag}-S`, tribes: [TRIBU] },
    });
    ids.squad = squad.id;
    // La tribu ajena necesita un squad que la declare: si no, no existe, y la
    // validación de `saveTemplate` la rechaza con razón.
    const otro = await prisma.squad.create({
      data: { name: `${tag}-SA`, tribes: [AJENA] },
    });
    ids.squadAjeno = otro.id;
    const roadmap = await prisma.roadmap.create({
      data: { name: `${tag}-R`, year: 2096, quarter: "Q1", squadId: squad.id },
    });
    ids.roadmap = roadmap.id;

    await prisma.user.create({
      data: { email: ADMIN, role: "ADMIN", squadId: null },
    });
    await prisma.user.create({
      data: { email: LEAD, role: "TECHNICAL_LEAD", squadId: squad.id },
    });

    const propia = await saveTemplate(
      { tribe: TRIBU, name: "NPI", nodes: NODOS },
      null
    );
    ids.version = propia.versionId;
    ids.template = propia.templateId;

    const ajena = await saveTemplate(
      {
        tribe: AJENA,
        name: "Ajena",
        nodes: [{ key: "f", kind: "PHASE", parentKey: null, name: "F" }],
      },
      null
    );
    ids.versionAjena = ajena.versionId;
  });

  afterAll(async () => {
    /*
      SQL crudo y no `deleteMany`: la extensión de borrado lógico convierte el
      borrado en un `update` que sólo marca `deletedAt`. Las tareas quedarían
      con su código reservado —`allocateTaskCode` los considera ocupados aunque
      estén borradas— y cada corrida quemaría cinco códigos más hasta que el
      alta empieza a fallar.
    */
    await prisma.$executeRawUnsafe(
      `DELETE FROM "TaskRelation" WHERE "taskId" IN (SELECT id FROM "Task" WHERE "projectId" IN (SELECT id FROM "Project" WHERE "roadmapId" = $1))`,
      ids.roadmap
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "Task" WHERE "projectId" IN (SELECT id FROM "Project" WHERE "roadmapId" = $1)`,
      ids.roadmap
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "Phase" WHERE "projectId" IN (SELECT id FROM "Project" WHERE "roadmapId" = $1)`,
      ids.roadmap
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ProjectMember" WHERE "projectId" IN (SELECT id FROM "Project" WHERE "roadmapId" = $1)`,
      ids.roadmap
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "Project" WHERE "roadmapId" = $1`,
      ids.roadmap
    );
    await prisma.$executeRawUnsafe(`DELETE FROM "Roadmap" WHERE id = $1`, ids.roadmap);
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ProcessTemplate" WHERE tribe IN ($1, $2)`,
      TRIBU,
      AJENA
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ActivityLog" WHERE "actorId" IN (SELECT id FROM "User" WHERE email IN ($1, $2))`,
      ADMIN,
      LEAD
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "User" WHERE email IN ($1, $2)`,
      ADMIN,
      LEAD
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "Squad" WHERE id IN ($1, $2)`,
      ids.squad,
      ids.squadAjeno
    );
  });

  describe("list_process_templates", () => {
    it("está marcada como sólo lectura", () => {
      const tool = TOOLS.find((t) => t.name === "list_process_templates");
      expect(tool?.readOnly).toBe(true);
    });

    it("devuelve los procesos de la tribu de quien opera, y dice cuáles se ramifican", async () => {
      const r = await como(LEAD, () => run("list_process_templates"));
      const t = (r as { templates: { name: string; tribe: string; porDestino: string[] }[] })
        .templates;
      expect(t.map((x) => x.name)).toEqual(["NPI"]);
      expect(t[0].tribe).toBe(TRIBU);
      expect(t[0].porDestino).toEqual(["ETA"]);
    });

    it("no muestra los de otras tribus", async () => {
      const r = await como(LEAD, () => run("list_process_templates"));
      const nombres = (r as { templates: { name: string }[] }).templates.map(
        (x) => x.name
      );
      expect(nombres).not.toContain("Ajena");
    });

    it("la administración las alcanza todas", async () => {
      const r = await como(ADMIN, () => run("list_process_templates"));
      const nombres = (r as { templates: { name: string }[] }).templates.map(
        (x) => x.name
      );
      expect(nombres).toContain("NPI");
      expect(nombres).toContain("Ajena");
    });
  });

  describe("create_project con proceso", () => {
    it("arma el árbol y devuelve qué se creó", async () => {
      const r = (await como(LEAD, () =>
        run("create_project", {
          roadmapId: ids.roadmap,
          name: `${tag}-CON-PROCESO`,
          plannedStart: "2026-09-21",
          templateVersionId: ids.version,
          destinations: ["ARG", "MEX", "COL"],
        })
      )) as {
        id: string;
        proceso: string;
        version: number;
        fases: number;
        tareas: number;
      };

      expect(r.proceso).toBe("NPI");
      expect(r.version).toBe(1);
      expect(r.fases).toBe(2);
      // EOP + el contenedor de ETA + tres ramas.
      expect(r.tareas).toBe(5);

      const titulos = (
        await prisma.task.findMany({
          where: { projectId: r.id },
          select: { title: true },
        })
      ).map((t) => t.title);
      expect(titulos).toContain("ETA · MEX");
    });

    it("sin proceso el proyecto nace vacío, como siempre", async () => {
      const r = (await como(LEAD, () =>
        run("create_project", {
          roadmapId: ids.roadmap,
          name: `${tag}-VACIO`,
        })
      )) as { id: string; siguiente: string };

      expect(await prisma.task.count({ where: { projectId: r.id } })).toBe(0);
      expect(r.siguiente).toContain("create_phase");
    });

    it("un proceso fuera de alcance se responde inexistente y no crea nada", async () => {
      const antes = await prisma.project.count({
        where: { roadmapId: ids.roadmap },
      });
      await expect(
        como(LEAD, () =>
          run("create_project", {
            roadmapId: ids.roadmap,
            name: `${tag}-NO-DEBE-EXISTIR`,
            templateVersionId: ids.versionAjena,
          })
        )
      ).rejects.toThrow(/does not exist/i);

      // Ni el nombre ni la tribu del proceso ajeno se filtran en el error, y
      // sobre todo: no quedó un proyecto vacío creado a medias.
      expect(
        await prisma.project.count({ where: { roadmapId: ids.roadmap } })
      ).toBe(antes);
    });
  });
});
