// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { ensureSquad } from "../helpers/fixtures";
import { createTask, updateTask } from "@/modules/tasks/service";
import { createProject } from "@/modules/projects/service";
import { allocateTaskCode } from "@/lib/task-code";
import type { TaskFormInput } from "@/modules/tasks/schema";
import type { ProjectFormInput } from "@/modules/projects/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

const task = (over: Partial<TaskFormInput>): TaskFormInput => ({
  projectId: "",
  title: "Tarea",
  status: "NOT_STARTED",
  priority: "MEDIUM",
  ...over,
});

const project = (over: Partial<ProjectFormInput>): ProjectFormInput =>
  ({
    roadmapId: "",
    name: "Proyecto",
    status: "NOT_STARTED",
    priority: "MEDIUM",
    budgetNotApplicable: true,
    ...over,
  }) as ProjectFormInput;

describe.skipIf(!hasDb)("código de la tarea (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  const projectIds: string[] = [];

  beforeAll(async () => {
    const sq = await ensureSquad("TEST-SQUAD-code", []);
    squadId = sq.id;
    const rm = await prisma.roadmap.create({
      data: {
        name: `ZZZCODE-R-${stamp}`,
        year: 2094,
        quarter: "Q1",
        squadId,
        status: "DRAFT",
      },
    });
    roadmapId = rm.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    for (const id of projectIds) {
      await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [id]);
      await c.query('DELETE FROM "Project" WHERE id=$1', [id]);
    }
    if (roadmapId) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [roadmapId]);
    if (squadId) await c.query('DELETE FROM "Squad" WHERE id=$1', [squadId]);
    await c.query(
      `DELETE FROM "ActivityLog" WHERE "entityType" IN ('Task','Project') AND "createdAt" > now() - interval '1 hour'`
    );
    await c.end();
    await prisma.$disconnect();
  });

  /** Proyecto nuevo por el servicio, que es el que deriva la clave. */
  async function nuevoProyecto(name: string, key?: string) {
    const p = await createProject(project({ roadmapId, name, key }), null);
    projectIds.push(p.id);
    return p;
  }

  it("el proyecto nace con clave derivada del nombre", async () => {
    const p = await nuevoProyecto(`ZZZCODE Plataforma ${stamp}`);
    // La raíz sale del nombre; el sufijo aparece sólo si ya está tomada, y en
    // esta base compartida puede estarlo por otro test.
    expect(p.key).toMatch(/^ZZZC\d*$/);
  });

  it("dos proyectos con la misma raíz no comparten clave", async () => {
    const a = await nuevoProyecto(`ZZZCODE Otra ${stamp}`);
    const b = await nuevoProyecto(`ZZZCODE Tercera ${stamp}`);
    expect(a.key).toMatch(/^ZZZC\d*$/);
    expect(b.key).toMatch(/^ZZZC\d*$/);
    expect(a.key).not.toBe(b.key);
  });

  it("una clave escrita a mano y tomada se rechaza", async () => {
    const p = await nuevoProyecto(`ZZZCODE Manual ${stamp}`, "ZZKEY1");
    expect(p.key).toBe("ZZKEY1");
    await expect(
      nuevoProyecto(`ZZZCODE Choca ${stamp}`, "ZZKEY1")
    ).rejects.toThrow(/already used by another project/);
  });

  it("cada alta recibe el siguiente número del proyecto", async () => {
    const p = await nuevoProyecto(`ZZZCODE Serie ${stamp}`, "ZZSER");
    const t1 = await createTask(task({ projectId: p.id, title: "Una" }), [], null);
    const t2 = await createTask(task({ projectId: p.id, title: "Otra" }), [], null);
    expect(t1.code).toBe("ZZSER-1");
    expect(t2.code).toBe("ZZSER-2");
  });

  it("dos altas simultáneas no comparten número", async () => {
    const p = await nuevoProyecto(`ZZZCODE Carrera ${stamp}`, "ZZCAR");
    const creadas = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createTask(task({ projectId: p.id, title: `Simultánea ${i}` }), [], null)
      )
    );
    const codes = creadas.map((t) => t.code);
    expect(new Set(codes).size).toBe(5);
  });

  it("mover la tarea a otro proyecto no le cambia el código", async () => {
    const origen = await nuevoProyecto(`ZZZCODE Origen ${stamp}`, "ZZORI");
    const destino = await nuevoProyecto(`ZZZCODE Destino ${stamp}`, "ZZDES");
    const t = await createTask(
      task({ projectId: origen.id, title: "Se muda" }),
      [],
      null
    );
    expect(t.code).toBe("ZZORI-1");

    // Se mueve como lo hace el traslado de una fase: cambia el proyecto de la
    // fila, no el código, que es lo que alguien ya copió.
    await prisma.task.update({
      where: { id: t.id },
      data: { projectId: destino.id },
    });
    const despues = await prisma.task.findFirstOrThrow({ where: { id: t.id } });
    expect(despues.code).toBe("ZZORI-1");
  });

  it("un proyecto sin clave recibe una al pedirle el primer código", async () => {
    // Es el camino de las filas que no pasan por el formulario: importadores,
    // scripts, fixtures. Sin esto, esas tareas nacerían sin número.
    const crudo = await prisma.project.create({
      data: { roadmapId, name: `ZZZCODE Crudo ${stamp}` },
    });
    projectIds.push(crudo.id);
    expect(crudo.key).toBeNull();

    const code = await allocateTaskCode(prisma, crudo.id);
    const despues = await prisma.project.findFirstOrThrow({
      where: { id: crudo.id },
    });
    expect(despues.key).toBeTruthy();
    expect(code).toBe(`${despues.key}-1`);
  });

  it("renombrar la clave del proyecto no renumera lo que ya existe", async () => {
    const p = await nuevoProyecto(`ZZZCODE Renombre ${stamp}`, "ZZOLD");
    const vieja = await createTask(
      task({ projectId: p.id, title: "Anterior" }),
      [],
      null
    );
    await prisma.project.update({ where: { id: p.id }, data: { key: "ZZNEW" } });
    const nueva = await createTask(
      task({ projectId: p.id, title: "Posterior" }),
      [],
      null
    );

    const antes = await prisma.task.findFirstOrThrow({ where: { id: vieja.id } });
    expect(antes.code).toBe("ZZOLD-1");
    expect(nueva.code).toBe("ZZNEW-2");
  });

  it("una subtarea también tiene código", async () => {
    const p = await nuevoProyecto(`ZZZCODE Arbol ${stamp}`, "ZZARB");
    const padre = await createTask(
      task({ projectId: p.id, title: "Padre" }),
      [],
      null
    );
    const hija = await createTask(
      task({ projectId: p.id, parentId: padre.id, title: "Hija" }),
      [],
      null
    );
    expect(hija.code).toBe("ZZARB-2");
  });

  it("editar una tarea no le toca el código", async () => {
    const p = await nuevoProyecto(`ZZZCODE Edicion ${stamp}`, "ZZEDI");
    const t = await createTask(task({ projectId: p.id, title: "Antes" }), [], null);
    await updateTask(
      t.id,
      task({ projectId: p.id, title: "Después" }),
      [],
      null
    );
    const despues = await prisma.task.findFirstOrThrow({ where: { id: t.id } });
    expect(despues.code).toBe(t.code);
  });
});
