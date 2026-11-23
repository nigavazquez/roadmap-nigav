// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { createPhase } from "@/modules/phases/service";
import { z } from "zod";
import { TOOLS } from "../../mcp/tools";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();
const ACTOR = `zzz-mcp-${stamp}@example.com`;

/** Ejecuta una tool por nombre, como haría un cliente MCP. */
const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la tool ${name}`);
  return tool.run(args) as Promise<never>;
};


/**
 * Corre una tool como alguien que NO es administración.
 *
 * El resto del archivo opera como ADMIN, que ahora **ve y escribe todo por su
 * rol**: un admin ya no sirve para probar un límite de alcance. Estos casos
 * necesitan una persona común, con squad, para que el techo exista.
 */
async function comoMiembro<T>(email: string, fn: () => Promise<T>): Promise<T> {
  const antes = process.env.ROADMAP_MCP_USER;
  process.env.ROADMAP_MCP_USER = email;
  try {
    return await fn();
  } finally {
    process.env.ROADMAP_MCP_USER = antes;
  }
}

describe.skipIf(!hasDb)("tools del servidor MCP (DB real)", () => {
  let squadId = "";
  let roadmapId = "";
  let projectId = "";
  let phaseId = "";
  let userId = "";
  let sprintId = "";

  beforeAll(async () => {
    process.env.ROADMAP_MCP_USER = ACTOR;
    delete process.env.ROADMAP_MCP_SQUAD;

    const sq = await prisma.squad.create({
      data: { name: `TEST-SQUAD-mcp-${stamp}`, tribes: ["ZZZTribu"] },
    });
    squadId = sq.id;
    const user = await prisma.user.create({
      data: {
        email: ACTOR, name: "MCP Test", role: "ADMIN", squadId,
        // El alcance de lectura sale de la tribu, no del squad.
      },
    });
    userId = user.id;
    const rm = await prisma.roadmap.create({
      data: { name: `ZZZTEST-M-${stamp}`, year: 2090, quarter: "Q4", squadId, status: "DRAFT" },
    });
    roadmapId = rm.id;
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-MP-${stamp}` },
    });
    projectId = pr.id;
    phaseId = (await createPhase(projectId, { name: "Fase MCP" }, null)).id;
    // La unicidad de sprint ahora es global por (año, número): hay que limpiar el
    // año antes de crear, o una corrida previa lo bloquea.
    await prisma.$executeRawUnsafe('DELETE FROM "Sprint" WHERE year = $1', 2090);
    sprintId = (
      await prisma.sprint.create({
        data: {
          name: `ZZZ Sprint 40 · 2090`,
          year: 2090,
          number: 40,
          startDate: new Date("2090-08-17T00:00:00-03:00"),
          endDate: new Date("2090-08-28T00:00:00-03:00"),
        },
      })
    ).id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DATABASE_URL_UNPOOLED,
      ssl: process.env.DATABASE_URL_UNPOOLED?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "Blocker" WHERE "projectId"=$1', [projectId]);
    await c.query('DELETE FROM "TaskAssignee" WHERE "userId"=$1', [userId]);
    await c.query('DELETE FROM "Task" WHERE "projectId"=$1', [projectId]);
    await c.query('DELETE FROM "Phase" WHERE "projectId"=$1', [projectId]);
    await c.query('DELETE FROM "Project" WHERE id=$1', [projectId]);
    /*
      Estas van por patrón y no por los ids de esta corrida: si `beforeAll`
      falla a mitad, las variables quedan vacías y el residuo sobrevive. Pasó
      de verdad —quedaron dos squads y dos usuarios ADMIN de prueba en la
      base—, así que cada corrida limpia también lo que dejó una anterior.
    */
    const SQ = "TEST-SQUAD-mcp-%";
    const US = "zzz-mcp-%";
    // Los sprints ya no cuelgan de un squad: se limpian por año.
    await c.query('DELETE FROM "Sprint" WHERE year = 2090');
    await c.query(`DELETE FROM "Roadmap" WHERE "squadId" IN (SELECT id FROM "Squad" WHERE name LIKE $1)`, [SQ]);
    await c.query(`DELETE FROM "TaskAssignee" WHERE "userId" IN (SELECT id FROM "User" WHERE email LIKE $1)`, [US]);
    await c.query(`DELETE FROM "Notification" WHERE "recipientId" IN (SELECT id FROM "User" WHERE email LIKE $1)`, [US]);
    await c.query(`DELETE FROM "ActivityLog" WHERE "actorId" IN (SELECT id FROM "User" WHERE email LIKE $1)`, [US]);
    await c.query(`DELETE FROM "User" WHERE email LIKE $1`, [US]);
    await c.query(`DELETE FROM "Squad" WHERE name LIKE $1`, [SQ]);
    await c.end();
    await prisma.$disconnect();
  });

  it("whoami identifica al actor y avisa el alcance de las lecturas", async () => {
    const me = await run("whoami");
    expect(me).toMatchObject({ email: ACTOR, role: "ADMIN" });
    expect(me).toHaveProperty("scope");
  });

  it("crea una tarea con criterios y la deja sin iniciar", async () => {
    const created = await run("create_task", {
      projectId,
      phaseId,
      title: "Tarea desde MCP",
      dueDate: "2090-08-20",
      estimatedHours: 4,
      ownerEmail: ACTOR,
      acceptanceCriteria: ["Compila", "Tiene tests"],
    });
    expect(created).toMatchObject({ status: "NOT_STARTED" });

    const detail = await run("get_task", { taskId: (created as { id: string }).id });
    expect(detail).toMatchObject({
      phase: "Fase MCP",
      owner: ACTOR,
      estimatedHours: 4,
      // El sprint sale de la fecha fin sin que la tool lo pida.
      sprint: "ZZZ Sprint 40 · 2090",
      sprintPinned: false,
    });
    expect((detail as { criteria: unknown[] }).criteria).toEqual([
      { index: 0, text: "Compila", done: false },
      { index: 1, text: "Tiene tests", done: false },
    ]);
  });

  it("crea una tarea etiquetada y devuelve su código", async () => {
    const created = (await run("create_task", {
      projectId,
      phaseId,
      title: "Tarea etiquetada desde MCP",
      tags: ["Deuda Técnica", "seguridad"],
    })) as unknown as { id: string; code: string; tags: string[] };

    // El código es con lo que el asistente nombra la tarea en lo que escriba.
    expect(created.code).toMatch(/^[A-Z0-9]{2,8}-\d+$/);
    expect(created.tags).toEqual(["Deuda Técnica", "seguridad"]);

    const detail = (await run("get_task", { taskId: created.id })) as unknown as {
      code: string;
      tags: string[];
    };
    expect(detail.code).toBe(created.code);
    expect(detail.tags).toEqual(["Deuda Técnica", "seguridad"]);
  });

  it("mandar etiquetas reemplaza el juego; omitirlas no lo toca", async () => {
    const created = (await run("create_task", {
      projectId,
      phaseId,
      title: "Tarea de reemplazo",
      tags: ["una", "otra"],
    })) as unknown as { id: string };

    await run("update_task", { taskId: created.id, tags: ["sola"] });
    let detail = (await run("get_task", { taskId: created.id })) as unknown as {
      tags: string[];
    };
    expect(detail.tags).toEqual(["sola"]);

    // Editar otro campo sin mandar etiquetas las deja como están: es lo que
    // hace cualquier otro campo de esta herramienta.
    await run("update_task", { taskId: created.id, title: "Otro título" });
    detail = (await run("get_task", { taskId: created.id })) as unknown as {
      tags: string[];
    };
    expect(detail.tags).toEqual(["sola"]);
  });

  it("rechaza más etiquetas de las que admite una tarea", async () => {
    await expect(
      run("create_task", {
        projectId,
        phaseId,
        title: "Tarea con demasiadas etiquetas",
        tags: Array.from({ length: 11 }, (_, i) => `t${i}`),
      })
    ).rejects.toThrow();
  });

  it("crea el contenedor completo: proyecto, fase y una tarea adentro", async () => {
    /*
      Es el ciclo que hacía falta para migrar sin la interfaz. Antes el MCP sólo
      podía crear tareas, así que el contenedor había que armarlo a mano en la
      aplicación y el asistente se quedaba a mitad de camino.
    */
    const pr = (await run("create_project", {
      roadmapId,
      name: `ZZZTEST-MCP-PR-${stamp}`,
      objective: "Migrar el trabajo del área",
      plannedStart: "2090-10-01",
      plannedEnd: "2090-12-31",
    })) as unknown as { id: string; status: string };
    expect(pr.id).toBeTruthy();
    // Nace sin iniciar salvo que se pida otra cosa, como la tarea.
    expect(pr.status).toBe("NOT_STARTED");

    const ph = (await run("create_phase", {
      projectId: pr.id,
      name: "Relevamiento",
    })) as unknown as { id: string; order: number };
    expect(ph.id).toBeTruthy();

    const tk = (await run("create_task", {
      projectId: pr.id,
      phaseId: ph.id,
      title: "Primera tarea migrada",
    })) as unknown as { id: string };
    expect(tk.id).toBeTruthy();

    // Y el ciclo cierra: get_project devuelve la fase con su id, que es de
    // donde el asistente lo saca para colgar lo que sigue.
    const detalle = (await run("get_project", { projectId: pr.id })) as unknown as {
      phases: { id: string; name: string; taskCount: number }[];
    };
    const fase = detalle.phases.find((f) => f.id === ph.id);
    expect(fase?.name).toBe("Relevamiento");
    expect(fase?.taskCount).toBe(1);

    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Phase" WHERE "projectId" = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "ProjectMember" WHERE "projectId" = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pr.id);
  });

  it("no crea un proyecto en un roadmap fuera de alcance", async () => {
    // Igual que las lecturas: fuera de alcance se responde como inexistente,
    // porque decir "existe pero no podés" ya confirma que ese id es algo.
    const otro = await prisma.squad.create({
      data: { name: `TEST-SQUAD-mcp-ajeno-${stamp}`, tribes: ["ZZZOtraTribu"] },
    });
    const rmAjeno = await prisma.roadmap.create({
      data: {
        name: `ZZZTEST-M-AJENO-${stamp}`,
        year: 2090, quarter: "Q2", squadId: otro.id, status: "DRAFT",
      },
    });

    /*
      `project:create` es una acción de administración, y la administración ve y
      escribe en todas las tribus por su rol: para ella no hay techo que probar.
      Se comprueba con una persona común, y lo que contesta es "no existe" y no
      "no tenés permiso": el alcance se resuelve **antes** que el permiso, para
      no confirmar que ese identificador corresponde a algo.
    */
    const miembro = `zzz-miembro-crea-${stamp}@example.com`;
    const u = await prisma.user.create({
      data: { email: miembro, name: "ZZZ Miembro", role: "DEVELOPER", squadId },
    });

    await comoMiembro(miembro, async () => {
      await expect(
        run("create_project", { roadmapId: rmAjeno.id, name: "No debería existir" })
      ).rejects.toThrow(/does not exist/i);
    });

    await prisma.$executeRawUnsafe('DELETE FROM "User" WHERE id = $1', u.id);

    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', rmAjeno.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', otro.id);
  });

  it("valida el proyecto antes de tocar la base", async () => {
    await expect(
      run("create_project", { roadmapId, name: "Fechas al revés",
        plannedStart: "2090-12-31", plannedEnd: "2090-10-01" })
    ).rejects.toThrow(/after the start/i);
  });

  it("edita un proyecto sin borrar lo que no se manda", async () => {
    /*
      El servicio recibe el formulario entero, así que una herramienta que
      mandara sólo los campos tocados borraría los otros dieciocho. Este test
      existe por eso: comprueba que lo no enviado sobreviva.
    */
    const pr = await prisma.project.create({
      data: {
        roadmapId,
        name: `ZZZTEST-UPD-${stamp}`,
        objective: "No me borres",
        slaCommitment: "48 h",
        priority: "LOW",
      },
    });

    const out = (await run("update_project", {
      projectId: pr.id,
      plannedEnd: "2090-12-31",
      status: "IN_PROGRESS",
    })) as unknown as { status: string };
    expect(out.status).toBe("IN_PROGRESS");

    const after = await prisma.project.findFirstOrThrow({ where: { id: pr.id } });
    expect(after.plannedEnd?.toISOString().slice(0, 10)).toBe("2090-12-31");
    // Lo que no viajó sigue ahí.
    expect(after.objective).toBe("No me borres");
    expect(after.slaCommitment).toBe("48 h");
    expect(after.priority).toBe("LOW");
    expect(after.name).toBe(`ZZZTEST-UPD-${stamp}`);

    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pr.id);
  });

  it("el período de compromiso: fijar, omitir no toca, null borra, y se filtra", async () => {
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-COMMIT-${stamp}`, plannedEnd: new Date("2091-06-30") },
    });
    const periodo = async () =>
      ((await run("get_project", { projectId: pr.id })) as unknown as {
        commitPeriod: string | null;
      }).commitPeriod;

    await run("update_project", { projectId: pr.id, commitPeriod: "2090-q4" });
    expect(await periodo()).toBe("2090-Q4");

    await run("update_project", { projectId: pr.id, status: "IN_PROGRESS" });
    expect(await periodo()).toBe("2090-Q4");

    const filtrados = (await run("list_projects", {
      commitPeriod: "2090-Q4",
      q: `${stamp}`,
      limit: 100,
    })) as unknown as { projects: { id: string; commitPeriod: string }[] };
    expect(filtrados.projects.map((x) => x.id)).toContain(pr.id);
    expect(filtrados.projects.every((x) => x.commitPeriod === "2090-Q4")).toBe(true);

    await run("update_project", { projectId: pr.id, commitPeriod: null });
    expect(await periodo()).toBeNull();

    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pr.id);
  });

  it("create_project nace con su período, y list_projects filtra los que no tienen", async () => {
    const con = (await run("create_project", {
      roadmapId,
      name: `ZZZTEST-COMMIT-NEW-${stamp}`,
      commitPeriod: "2091-Q1",
    })) as unknown as { id: string };
    const sin = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-COMMIT-NONE-${stamp}` },
    });

    const detalle = (await run("get_project", { projectId: con.id })) as unknown as {
      commitPeriod: string | null;
    };
    expect(detalle.commitPeriod).toBe("2091-Q1");

    const ninguno = (await run("list_projects", {
      commitPeriod: "NONE",
      q: `${stamp}`,
      limit: 100,
    })) as unknown as { total: number; projects: { id: string; commitPeriod: string | null }[] };
    const ids = ninguno.projects.map((x) => x.id);
    expect(ids).toContain(sin.id);
    expect(ids).not.toContain(con.id);
    expect(ninguno.projects.every((x) => x.commitPeriod === null)).toBe(true);

    await prisma.$executeRawUnsafe(
      'DELETE FROM "Project" WHERE id = ANY($1)',
      [con.id, sin.id]
    );
  });

  it.each([
    ["update_project", { projectId: "x", commitPeriod: "Q4 2090" }],
    ["create_project", { roadmapId: "x", name: "x", commitPeriod: "2090-Q5" }],
    ["list_projects", { commitPeriod: "Q4 2090" }],
    // La forma es válida pero el año no: el dominio no lo reconoce, y sin
    // rechazarlo acá el filtro se ignoraba y volvían todos los proyectos.
    ["list_projects", { commitPeriod: "1999-Q4" }],
  ])("%s rechaza un período mal formado diciendo la forma esperada", (nombre, args) => {
    const tool = TOOLS.find((t) => t.name === nombre)!;
    const r = z.object(tool.input as z.ZodRawShape).safeParse(args);
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(/YYYY-QN/);
  });

  it("no deja completar un proyecto con una tarea crítica abierta", async () => {
    // La regla ya existía en el dominio; lo que se comprueba es que la
    // herramienta la herede en vez de esquivarla.
    const pr = await prisma.project.create({
      data: { roadmapId, name: `ZZZTEST-CRIT-${stamp}` },
    });
    const ph = await createPhase(pr.id, { name: "F" }, null);
    await prisma.task.create({
      data: {
        projectId: pr.id, phaseId: ph.id, title: "Crítica abierta",
        status: "NOT_STARTED", priority: "CRITICAL",
      },
    });

    await expect(
      run("update_project", { projectId: pr.id, status: "COMPLETED" })
    ).rejects.toThrow(/critical/i);

    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE "projectId" = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Phase" WHERE "projectId" = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pr.id);
  });

  it("editar el período de un roadmap recalcula sus fechas", async () => {
    // Las fechas no se mandan: salen del período. Es lo que impide que un
    // roadmap declarado Q4 arranque en junio.
    const out = (await run("update_roadmap", {
      roadmapId,
      periodType: "HALF",
      quarter: "Q3",
    })) as unknown as { startDate: string; endDate: string; period: string };
    expect(out.startDate).toBe("2090-07-01");
    expect(out.endDate).toBe("2090-12-31");
    expect(out.period).toMatch(/semestre/i);

    // Se deja como estaba para no ensuciar al resto del archivo.
    await run("update_roadmap", { roadmapId, periodType: "QUARTER", quarter: "Q4" });
  });

  it("edita el nombre de una fase sin tocar su descripción", async () => {
    const ph = await createPhase(
      projectId,
      { name: `ZZZTEST-FASE-${stamp}`, description: "Se queda" },
      null
    );
    await run("update_phase", { phaseId: ph.id, name: "Nombre nuevo" });

    const after = await prisma.phase.findFirstOrThrow({ where: { id: ph.id } });
    expect(after.name).toBe("Nombre nuevo");
    expect(after.description).toBe("Se queda");

    await prisma.$executeRawUnsafe('DELETE FROM "Phase" WHERE id = $1', ph.id);
  });

  it("no edita un proyecto de otra tribu", async () => {
    const otro = await prisma.squad.create({
      data: { name: `TEST-SQUAD-upd-ajeno-${stamp}`, tribes: ["ZZZOtraTribu"] },
    });
    const rm = await prisma.roadmap.create({
      data: {
        name: `ZZZTEST-U-AJENO-${stamp}`, year: 2090, quarter: "Q1",
        squadId: otro.id, status: "DRAFT",
      },
    });
    const pr = await prisma.project.create({
      data: { roadmapId: rm.id, name: `ZZZTEST-U-AJENO-PR-${stamp}` },
    });

    /*
      El caso que da sentido al techo: esta persona es **líder del proyecto
      ajeno**, así que el permiso le alcanza de sobra. Igual no puede, porque
      pertenecer a un proyecto habilita QUÉ se puede hacer y el alcance define
      HASTA DÓNDE. Antes esto pasaba: `get_task` decía "no existe" y
      `update_task` funcionaba.
    */
    const miembro = `zzz-miembro-edita-${stamp}@example.com`;
    const u = await prisma.user.create({
      data: { email: miembro, name: "ZZZ Miembro", role: "DEVELOPER", squadId },
    });
    await prisma.projectMember.create({
      data: { projectId: pr.id, userId: u.id },
    });

    await comoMiembro(miembro, async () => {
      await expect(
        run("update_project", { projectId: pr.id, status: "COMPLETED" })
      ).rejects.toThrow(/does not exist/i);
      await expect(
        run("update_roadmap", { roadmapId: rm.id, name: "No" })
      ).rejects.toThrow(/does not exist/i);
    });

    // La membresía primero: la FK la protege y borrar al revés falla.
    await prisma.$executeRawUnsafe('DELETE FROM "ProjectMember" WHERE "userId" = $1', u.id);
    await prisma.$executeRawUnsafe('DELETE FROM "User" WHERE id = $1', u.id);

    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', rm.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', otro.id);
  });

  it("no deja crear una tarea de primer nivel sin fase", async () => {
    await expect(
      run("create_task", { projectId, title: "Sin fase" })
    ).rejects.toThrow(/phase/i);
  });

  it("respeta el tope de un solo nivel de subtarea", async () => {
    const padre = (await run("create_task", {
      projectId,
      phaseId,
      title: "Padre",
    })) as { id: string };
    const hija = (await run("create_task", {
      projectId,
      parentId: padre.id,
      title: "Subtarea",
    })) as { id: string };
    await expect(
      run("create_task", { projectId, parentId: hija.id, title: "Nieta" })
    ).rejects.toThrow(/last level|subtask/i);
  });

  it("el cambio de estado sella las fechas reales, como el Kanban", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "Ciclo de vida",
    })) as { id: string };

    const enCurso = await run("set_task_status", { taskId: t.id, status: "IN_PROGRESS" });
    expect(enCurso).toMatchObject({ status: "IN_PROGRESS" });
    expect((enCurso as { actualStart: string | null }).actualStart).not.toBeNull();

    const listo = await run("set_task_status", { taskId: t.id, status: "COMPLETED" });
    expect(listo).toMatchObject({ status: "COMPLETED", progress: 100 });
    expect((listo as { spentHours: number | null }).spentHours).toBeGreaterThan(0);
  });

  it("sella un cambio de estado que ya había ocurrido", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "Etapa cerrada afuera de la app",
    })) as { id: string };

    const dia = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return d.toISOString().slice(0, 10);
    };

    const enCurso = await run("set_task_status", {
      taskId: t.id,
      status: "IN_PROGRESS",
      occurredOn: dia(12),
    });
    expect((enCurso as { actualStart: string | null }).actualStart).toBe(dia(12));

    const listo = await run("set_task_status", {
      taskId: t.id,
      status: "COMPLETED",
      occurredOn: dia(9),
    });
    expect((listo as { actualEnd: string | null }).actualEnd).toBe(dia(9));
  });

  it("rechaza un día imposible diciendo cuál condición falló", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "Día imposible",
    })) as { id: string };

    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    await expect(
      run("set_task_status", {
        taskId: t.id,
        status: "IN_PROGRESS",
        occurredOn: manana.toISOString().slice(0, 10),
      })
    ).rejects.toThrow(/future/i);

    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);
    await run("set_task_status", {
      taskId: t.id,
      status: "IN_PROGRESS",
      occurredOn: ayer.toISOString().slice(0, 10),
    });
    const viejo = new Date();
    viejo.setDate(viejo.getDate() - 30);
    await expect(
      run("set_task_status", {
        taskId: t.id,
        status: "COMPLETED",
        occurredOn: viejo.toISOString().slice(0, 10),
      })
    ).rejects.toThrow(/before it begins/i);
  });

  it("bloquear exige motivo y lo deja registrado", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "A bloquear",
    })) as { id: string };

    await expect(
      run("set_task_status", { taskId: t.id, status: "BLOCKED" })
    ).rejects.toThrow(/block_task/);

    await run("block_task", { taskId: t.id, reason: "Falta acceso a la VPN" });
    const detail = await run("get_task", { taskId: t.id });
    expect(detail).toMatchObject({ status: "BLOCKED", blocker: "Falta acceso a la VPN" });

    // Salir de bloqueado cierra el bloqueo, igual que arrastrar la tarjeta.
    await run("set_task_status", { taskId: t.id, status: "IN_PROGRESS" });
    const after = await run("get_task", { taskId: t.id });
    expect(after).toMatchObject({ status: "IN_PROGRESS", blocker: null });
  });

  it("editar sólo toca lo que se manda", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "Título original",
      estimatedHours: 3,
      dueDate: "2090-08-20",
    })) as { id: string };

    await run("update_task", { taskId: t.id, estimatedHours: 8 });
    const detail = await run("get_task", { taskId: t.id });
    expect(detail).toMatchObject({
      title: "Título original",
      estimatedHours: 8,
      plannedEnd: "2090-08-20",
      phase: "Fase MCP",
    });
  });

  it("fijar el sprint a mano sobrevive a una edición posterior", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "Sprint fijado",
      dueDate: "2090-08-20",
      sprintId,
    })) as { id: string };
    expect(await run("get_task", { taskId: t.id })).toMatchObject({ sprintPinned: true });

    await run("update_task", { taskId: t.id, title: "Sprint fijado (editada)" });
    expect(await run("get_task", { taskId: t.id })).toMatchObject({
      sprintPinned: true,
      sprint: "ZZZ Sprint 40 · 2090",
    });
  });

  it("tilda un criterio de aceptación por su índice", async () => {
    const t = (await run("create_task", {
      projectId,
      phaseId,
      title: "Con criterios",
      acceptanceCriteria: ["Uno", "Dos"],
    })) as { id: string };

    const res = await run("set_acceptance_criterion", { taskId: t.id, index: 1, done: true });
    expect((res as { criteria: { done: boolean }[] }).criteria).toEqual([
      { index: 0, text: "Uno", done: false },
      { index: 1, text: "Dos", done: true },
    ]);
  });

  it("valida la entrada antes de tocar la base", async () => {
    await expect(run("create_task", { projectId })).rejects.toThrow();
    await expect(
      run("set_task_status", { taskId: "x", status: "NO_EXISTE" })
    ).rejects.toThrow();
  });

  it("rechaza un actor que no existe", async () => {
    process.env.ROADMAP_MCP_USER = "nadie@example.com";
    await expect(run("whoami")).rejects.toThrow(/No user/);
    process.env.ROADMAP_MCP_USER = ACTOR;
  });

  it("log_task_note deja la anotación y respeta el alcance", async () => {
    const tk = await prisma.task.findFirst({
      where: { title: { startsWith: "ZZZTEST" } },
      select: { id: true },
    });
    if (!tk) return;

    const r = (await run("log_task_note", {
      taskId: tk.id,
      note: "Decidí índice compuesto. PR: [#42](https://example.com/pr/42)",
    })) as { id: string };
    expect(r.id).toBeTruthy();

    // Queda como bitácora y no como conversación: son dos solapas distintas.
    const entrada = await prisma.comment.findFirst({ where: { id: r.id } });
    expect(entrada?.kind).toBe("AGENT");
    expect(entrada?.taskId).toBe(tk.id);

    // Y no interrumpe a nadie.
    const avisos = await prisma.notification.count({
      where: { entityId: tk.id, type: "NEW_COMMENT" },
    });
    expect(avisos).toBe(0);

    await prisma.$executeRawUnsafe('DELETE FROM "Comment" WHERE id = $1', r.id);
  });

  it("no anota en la bitácora de una tarea fuera de alcance", async () => {
    const otro = await prisma.squad.create({
      data: { name: `TEST-SQUAD-log-ajeno-${stamp}`, tribes: ["ZZZOtraTribu"] },
    });
    const rm = await prisma.roadmap.create({
      data: {
        name: `ZZZTEST-LOG-AJENO-${stamp}`, year: 2090, quarter: "Q3",
        squadId: otro.id, status: "DRAFT",
      },
    });
    const pr = await prisma.project.create({
      data: { roadmapId: rm.id, name: `ZZZTEST-LOG-AJENO-PR-${stamp}` },
    });
    const ph = await prisma.phase.create({
      data: { projectId: pr.id, name: "Fase", order: 1 },
    });
    const tk = await prisma.task.create({
      data: { projectId: pr.id, phaseId: ph.id, title: `ZZZTEST-LOG-AJENO-TK-${stamp}` },
    });

    const miembro = `zzz-miembro-log-${stamp}@example.com`;
    const u = await prisma.user.create({
      data: { email: miembro, name: "ZZZ Miembro", role: "DEVELOPER", squadId },
    });
    await prisma.projectMember.create({
      data: { projectId: pr.id, userId: u.id },
    });

    await comoMiembro(miembro, async () => {
      await expect(
        run("log_task_note", { taskId: tk.id, note: "No debería entrar" })
      ).rejects.toThrow(/does not exist/i);
    });

    await prisma.$executeRawUnsafe('DELETE FROM "ProjectMember" WHERE "userId" = $1', u.id);
    await prisma.$executeRawUnsafe('DELETE FROM "User" WHERE id = $1', u.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE id = $1', tk.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Phase" WHERE id = $1', ph.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE id = $1', pr.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', rm.id);
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', otro.id);
  });

});
