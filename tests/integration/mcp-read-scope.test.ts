// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { TOOLS } from "@mcp/tools";

/**
 * Alcance de lectura del servidor MCP.
 *
 * Existe porque cuatro consultas devolvían contenido con sólo tener el
 * identificador, sin mirar el squad. Mientras la superficie sólo la alcanzaba
 * quien ya tenía el código y la base, no importaba; al exponerla por red, cada
 * una es una fuga.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();
const ACTOR = `zzz-scope-${stamp}@example.com`;

const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la tool ${name}`);
  return tool.run(args) as Promise<never>;
};

describe.skipIf(!hasDb)("alcance de lectura del MCP (DB real)", () => {
  const ids = { squads: [] as string[], users: [] as string[], roadmaps: [] as string[], projects: [] as string[], tasks: [] as string[] };
  let miProyecto = "";
  let ajenoProyecto = "";
  let miTarea = "";
  let ajenaTarea = "";

  beforeAll(async () => {
    process.env.ROADMAP_MCP_USER = ACTOR;

    // Dos squads con tribus distintas: el mío y uno ajeno.
    const mio = await prisma.squad.create({
      data: { name: `ZZZ Mio ${stamp}`, tribes: ["Platforms"] },
    });
    const ajeno = await prisma.squad.create({
      data: { name: `ZZZ Ajeno ${stamp}`, tribes: ["Operations"] },
    });
    ids.squads.push(mio.id, ajeno.id);

    const u = await prisma.user.create({
      data: {
        email: ACTOR, name: `Scope ${stamp}`, role: "DEVELOPER",
        squadId: mio.id,
        /*
          MEMBER y no ADMIN: la administración ve todo por su rol, así que un
          admin no serviría para probar un límite. El alcance sale de la TRIBU
          —dos squads pueden compartirla y acotar por squad separaría gente que
          trabaja junta— y la tribu se deriva de este squad.
        */
      },
    });
    ids.users.push(u.id);

    for (const [squadId, quarter] of [[mio.id, "Q1"], [ajeno.id, "Q2"]] as const) {
      const rm = await prisma.roadmap.create({
        data: { name: `ZZZ RM ${quarter} ${stamp}`, year: 2095, quarter, squadId },
      });
      ids.roadmaps.push(rm.id);
      const pr = await prisma.project.create({
        data: { name: `ZZZ Proyecto ${quarter} ${stamp}`, roadmapId: rm.id },
      });
      ids.projects.push(pr.id);
      const ph = await prisma.phase.create({
        data: { projectId: pr.id, name: "Fase", order: 1 },
      });
      const tk = await prisma.task.create({
        data: { projectId: pr.id, phaseId: ph.id, title: `ZZZ Tarea ${quarter} ${stamp}` },
      });
      ids.tasks.push(tk.id);
      if (squadId === mio.id) { miProyecto = pr.id; miTarea = tk.id; }
      else { ajenoProyecto = pr.id; ajenaTarea = tk.id; }
    }
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = ANY($1)', [ids.users]);
    await c.query('DELETE FROM "Task" WHERE "projectId" = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "Phase" WHERE "projectId" = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "Project" WHERE id = ANY($1)', [ids.projects]);
    await c.query('DELETE FROM "Roadmap" WHERE id = ANY($1)', [ids.roadmaps]);
    await c.query('UPDATE "User" SET "squadId"=NULL WHERE id = ANY($1)', [ids.users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [ids.users]);
    await c.query('DELETE FROM "Squad" WHERE id = ANY($1)', [ids.squads]);
    await c.end();
    delete process.env.ROADMAP_MCP_USER;
    await prisma.$disconnect();
  });

  it("get_project devuelve lo de la propia tribu", async () => {
    const out = (await run("get_project", { projectId: miProyecto })) as { id: string };
    expect(out.id).toBe(miProyecto);
  });

  it("get_project responde «no existe» para el de otra tribu, no «no podés»", async () => {
    // Decir "existe pero no podés verlo" ya confirma que el identificador es real.
    await expect(run("get_project", { projectId: ajenoProyecto })).rejects.toThrow(
      /does not exist/i
    );
  });

  it("get_task devuelve la de la propia tribu", async () => {
    const out = (await run("get_task", { taskId: miTarea })) as { id: string };
    expect(out.id).toBe(miTarea);
  });

  it("get_task responde «no existe» para la de otro squad", async () => {
    await expect(run("get_task", { taskId: ajenaTarea })).rejects.toThrow(/does not exist/i);
  });

  it("el mensaje de fuera de alcance es idéntico al de inexistente", async () => {
    // Si difirieran, la diferencia misma sería el canal de fuga.
    const inexistente = await run("get_project", { projectId: "clzzzzzzzzzzzzzzzzzzzzzzz" })
      .then(() => null)
      .catch((e: Error) => e.message);
    const ajeno = await run("get_project", { projectId: ajenoProyecto })
      .then(() => null)
      .catch((e: Error) => e.message);
    expect(ajeno).toBe(inexistente);
  });

  it("get_roadmap responde «no existe» para el de otra tribu", async () => {
    const ajeno = await prisma.roadmap.findFirstOrThrow({
      where: { squad: { NOT: { tribes: { has: "Platforms" } } } },
      select: { id: true },
    });
    await expect(run("get_roadmap", { roadmapId: ajeno.id })).rejects.toThrow(
      /does not exist/i
    );
  });

  it("get_roadmap devuelve el de la propia tribu, con su período", async () => {
    const propio = await prisma.roadmap.findFirstOrThrow({
      where: { squad: { tribes: { has: "Platforms" } } },
      select: { id: true },
    });
    const out = (await run("get_roadmap", { roadmapId: propio.id })) as {
      id: string;
      period: string;
    };
    expect(out.id).toBe(propio.id);
    expect(out.period).toMatch(/Q\d 20\d\d|semestre|Año/);
  });

  /**
   * Inventario de las lecturas que reciben un identificador, revisadas una por
   * una. No se deduce del código: `run` es el envoltorio que arma `defineTool`,
   * así que mirar su fuente no dice nada sobre la implementación real.
   *
   * Es un alambre de tropiezo, no una demostración: si se agrega una lectura que
   * toma un id, esta lista deja de coincidir y hay que revisar el alcance antes
   * de exponerla.
   */
  const LECTURAS_CON_ID = [
    "get_project", // acota por el squad del roadmap
    "get_task", // acota por el squad del proyecto de la tarea
    "list_tasks", // acota por squad en la consulta
    "get_roadmap", // acota por el squad del roadmap
    // Acota por las tribus del squad en la consulta: pedir la ronda de otra
    // tribu devuelve vacío, porque el techo se interseca con el filtro.
    "list_wishlist",
  ];

  it("ninguna lectura nueva con identificador entra sin revisar el alcance", () => {
    const conId = TOOLS.filter(
      (t) => t.readOnly && Object.keys(t.input).some((k) => /Id$/.test(k))
    ).map((t) => t.name);
    expect(conId.sort()).toEqual([...LECTURAS_CON_ID].sort());
  });
});
