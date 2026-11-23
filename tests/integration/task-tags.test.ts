// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { ensureSquad } from "../helpers/fixtures";
import { createTask } from "@/modules/tasks/service";
import { setTaskTags } from "@/modules/tags/service";
import { listTagCatalog, listTaskTags } from "@/modules/tags/queries";
import { MAX_TASK_TAGS } from "@/config/tasks";
import type { TaskFormInput } from "@/modules/tasks/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

const task = (over: Partial<TaskFormInput>): TaskFormInput => ({
  projectId: "",
  title: "Tarea",
  status: "NOT_STARTED",
  priority: "MEDIUM",
  ...over,
});

describe.skipIf(!hasDb)("etiquetas de la tarea (DB real)", () => {
  let squadId = "";
  let otroSquadId = "";
  let roadmapId = "";
  let otroRoadmapId = "";
  let projectId = "";
  let otroProjectId = "";
  let taskId = "";
  let ajenaId = "";

  beforeAll(async () => {
    const sq = await ensureSquad(`TEST-SQUAD-tags-${stamp}`, []);
    squadId = sq.id;
    const otro = await ensureSquad(`TEST-SQUAD-tags-otro-${stamp}`, []);
    otroSquadId = otro.id;

    const rm = await prisma.roadmap.create({
      data: {
        name: `ZZZTAG-R-${stamp}`,
        year: 2093,
        quarter: "Q1",
        squadId,
        status: "DRAFT",
      },
    });
    roadmapId = rm.id;
    const rm2 = await prisma.roadmap.create({
      data: {
        name: `ZZZTAG-R2-${stamp}`,
        year: 2093,
        quarter: "Q2",
        squadId: otroSquadId,
        status: "DRAFT",
      },
    });
    otroRoadmapId = rm2.id;

    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTAG-P-${stamp}`, key: `ZT${stamp % 1000}` },
    });
    projectId = pr.id;
    const pr2 = await prisma.project.create({
      data: {
        roadmapId: otroRoadmapId,
        name: `ZZZTAG-P2-${stamp}`,
        key: `ZU${stamp % 1000}`,
      },
    });
    otroProjectId = pr2.id;

    const t = await createTask(task({ projectId, title: "Etiquetable" }), [], null);
    taskId = t.id;
    const ajena = await createTask(
      task({ projectId: otroProjectId, title: "De otro squad" }),
      [],
      null
    );
    ajenaId = ajena.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    for (const id of [projectId, otroProjectId]) {
      if (!id) continue;
      await c.query(
        'DELETE FROM "TaskTag" WHERE "taskId" IN (SELECT id FROM "Task" WHERE "projectId"=$1)',
        [id]
      );
      await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [id]);
      await c.query('DELETE FROM "Project" WHERE id=$1', [id]);
    }
    for (const id of [squadId, otroSquadId]) {
      if (!id) continue;
      await c.query('DELETE FROM "Tag" WHERE "squadId"=$1', [id]);
    }
    for (const id of [roadmapId, otroRoadmapId]) {
      if (id) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [id]);
    }
    for (const id of [squadId, otroSquadId]) {
      if (id) await c.query('DELETE FROM "Squad" WHERE id=$1', [id]);
    }
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Task','Project') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  it("una etiqueta se crea escribiéndola", async () => {
    const puestas = await setTaskTags(taskId, ["Deuda Técnica"], null);
    expect(puestas.map((t) => t.slug)).toEqual(["deuda-tecnica"]);

    const enLaTarea = await listTaskTags(taskId);
    expect(enLaTarea.map((t) => t.name)).toEqual(["Deuda Técnica"]);
  });

  it("la etiqueta nace en el squad del proyecto de la tarea", async () => {
    const fila = await prisma.tag.findFirstOrThrow({
      where: { slug: "deuda-tecnica", squadId },
    });
    expect(fila.squadId).toBe(squadId);
  });

  it("dos grafías de la misma palabra son una sola etiqueta", async () => {
    await setTaskTags(taskId, ["deuda tecnica", "DEUDA  Técnica"], null);
    const enLaTarea = await listTaskTags(taskId);
    expect(enLaTarea).toHaveLength(1);
    // Se conserva la forma con la que se la escribió la primera vez: cambiarla
    // le cambiaría la cara a todas las tareas que ya la tenían.
    expect(enLaTarea[0].name).toBe("Deuda Técnica");
  });

  it("mandar el juego completo reemplaza, no suma", async () => {
    await setTaskTags(taskId, ["seguridad", "plataforma"], null);
    const enLaTarea = await listTaskTags(taskId);
    expect(enLaTarea.map((t) => t.slug)).toEqual(["seguridad", "plataforma"]);
  });

  it("quitar una etiqueta de la tarea no la borra del catálogo", async () => {
    await setTaskTags(taskId, ["seguridad"], null);
    expect((await listTaskTags(taskId)).map((t) => t.slug)).toEqual(["seguridad"]);
    // El catálogo es el vocabulario del squad, no la lista de lo que está en uso.
    expect(
      await prisma.tag.findFirst({ where: { squadId, slug: "plataforma" } })
    ).not.toBeNull();
  });

  it("no deja pasar el tope de etiquetas por tarea", async () => {
    const muchas = Array.from({ length: MAX_TASK_TAGS + 1 }, (_, i) => `tope-${i}`);
    await expect(setTaskTags(taskId, muchas, null)).rejects.toThrow(
      new RegExp(`at most ${MAX_TASK_TAGS}`)
    );
  });

  it("el tope se mide después de colapsar las repetidas", async () => {
    // Diez nombres que son dos etiquetas no deberían rebotar contra el tope.
    const repetidas = Array.from({ length: MAX_TASK_TAGS + 4 }, (_, i) =>
      i % 2 === 0 ? "Repetida" : "REPETIDA "
    );
    await expect(setTaskTags(taskId, repetidas, null)).resolves.toHaveLength(1);
  });

  it("el catálogo se acota al alcance que se le pide", async () => {
    await setTaskTags(ajenaId, ["ajena"], null);

    const propio = await listTagCatalog([squadId]);
    expect(propio.map((t) => t.slug)).not.toContain("ajena");

    const ambos = await listTagCatalog([squadId, otroSquadId]);
    expect(ambos.map((t) => t.slug)).toContain("ajena");
  });

  it("el catálogo ordena por uso: la basura de un solo uso queda abajo", async () => {
    await setTaskTags(taskId, ["muy-usada"], null);
    const otra = await createTask(
      task({ projectId, title: "Otra etiquetable" }),
      [],
      null
    );
    await setTaskTags(otra.id, ["muy-usada", "poco-usada"], null);

    const catalogo = await listTagCatalog([squadId]);
    const usada = catalogo.findIndex((t) => t.slug === "muy-usada");
    const poco = catalogo.findIndex((t) => t.slug === "poco-usada");
    expect(usada).toBeGreaterThanOrEqual(0);
    expect(usada).toBeLessThan(poco);
  });

  it("dejar la tarea sin etiquetas las quita todas", async () => {
    await setTaskTags(taskId, [], null);
    expect(await listTaskTags(taskId)).toEqual([]);
  });

  it("etiquetar deja constancia en el historial", async () => {
    await setTaskTags(taskId, ["auditada"], null);
    const entrada = await prisma.activityLog.findFirst({
      where: { entityType: "Task", entityId: taskId, field: "tags" },
      orderBy: { createdAt: "desc" },
    });
    expect(entrada?.newValue).toBe("auditada");
  });
});
