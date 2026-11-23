// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { whereForSprints } from "@/lib/filters";

/**
 * El `where` que arma `whereForSprints` contra la base de verdad.
 *
 * Los casos de forma los cubre el test unitario; acá se comprueba que lo que
 * devuelve **selecciona lo que dice**, sobre todo la unión de «sin sprint» con
 * un sprint, que es un `OR` y es el caso que se puede escribir mal sin que el
 * tipado se queje.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZMS-${Date.now()}`;

describe.skipIf(!hasDb)("recorte por varios sprints (DB real)", () => {
  let squadId = "", roadmapId = "", projectId = "";
  let s18 = "", s19 = "";

  const traer = async (filtro: string | undefined) =>
    (await prisma.task.findMany({
      where: { projectId, ...whereForSprints(filtro) },
      select: { title: true },
      orderBy: { title: "asc" },
    })).map((t) => t.title.replace(`${marca}-`, ""));

  beforeAll(async () => {
    const sq = await prisma.squad.create({ data: { name: `${marca}-sq`, tribes: ["Platforms"] } });
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: { name: `${marca}-rm`, year: 2099, quarter: "Q4", squadId, status: "IN_PROGRESS" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `${marca}-pr`, key: `M${String(Date.now()).slice(-5)}` },
    });
    projectId = pr.id;
    const a = await prisma.sprint.create({
      data: { name: `${marca} 18`, year: 2099, number: 118,
              startDate: new Date("2099-01-01"), endDate: new Date("2099-01-14") },
    });
    const b = await prisma.sprint.create({
      data: { name: `${marca} 19`, year: 2099, number: 119,
              startDate: new Date("2099-01-15"), endDate: new Date("2099-01-28") },
    });
    s18 = a.id; s19 = b.id;
    for (const [suf, sprintId] of [["en18", s18], ["en19", s19], ["suelta", null]] as const) {
      await prisma.task.create({
        data: { projectId, title: `${marca}-${suf}`, sprintId, sprintPinned: true },
      });
    }
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "Task" WHERE "projectId" = $1', [projectId]);
    await c.query('DELETE FROM "Project" WHERE id = $1', [projectId]);
    await c.query('DELETE FROM "Roadmap" WHERE id = $1', [roadmapId]);
    await c.query('DELETE FROM "Squad" WHERE id = $1', [squadId]);
    await c.query('DELETE FROM "Sprint" WHERE id = ANY($1)', [[s18, s19]]);
    await c.end();
    await prisma.$disconnect();
  });

  it("sin filtro trae las tres", async () => {
    expect(await traer(undefined)).toEqual(["en18", "en19", "suelta"]);
  });

  it("un sprint trae sólo la suya", async () => {
    expect(await traer(s18)).toEqual(["en18"]);
  });

  it("dos sprints traen las dos, y no la suelta", async () => {
    expect(await traer(`${s18},${s19}`)).toEqual(["en18", "en19"]);
  });

  it("«backlog» solo trae la suelta", async () => {
    expect(await traer("backlog")).toEqual(["suelta"]);
  });

  it("«backlog» con un sprint trae la unión: lo que cierra y lo que no se ubicó", async () => {
    expect(await traer(`backlog,${s19}`)).toEqual(["en19", "suelta"]);
  });
});
