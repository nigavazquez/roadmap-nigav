// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { scopeFor, effectiveSquadIds, squadIdsOfTribe } from "@/lib/scope";
import { getProject, listProjects } from "@/modules/projects/queries";
import { getRoadmap, listRoadmaps } from "@/modules/roadmaps/queries";
import { getTaskDetail } from "@/modules/tasks/queries";
import { getExportDataset } from "@/modules/exports/datasets";

/**
 * El alcance dejó de ser una preferencia.
 *
 * Antes el "squad activo" salía de una cookie que cada uno elegía, con todos los
 * squads ofrecidos a todo el mundo: servía para mirar de a poco, no para
 * limitar. La unidad de visibilidad es la **tribu**, porque dos squads pueden
 * compartirla —Infraestructura IT y Platform son las dos Platforms— y acotar por
 * squad separaría a gente que trabaja junta.
 *
 * La tribu ya no se declara: se deriva del **squad** de la persona, que es su
 * única pertenencia. Por eso acá se entra por `squadId` y se espera que el
 * alcance abra hasta los squads hermanos de su tribu.
 */
const marca = `ZZZTRIBU-${Date.now()}`;
const MIA = `${marca}-mia`;
const AJENA = `${marca}-ajena`;
let squadA = "";
let squadB = "";
let squadAjeno = "";
/** Índice 0 y 1 son de mi tribu; el 2 es de la ajena. */
const roadmapIds: string[] = [];
const projectIds: string[] = [];
const taskIds: string[] = [];

beforeAll(async () => {
  // Dos squads de MI tribu, uno de otra. Es la forma que tiene el área hoy.
  squadA = (await prisma.squad.create({
    data: { name: `${marca}-A`, tribes: [MIA] },
  })).id;
  squadB = (await prisma.squad.create({
    data: { name: `${marca}-B`, tribes: [MIA] },
  })).id;
  squadAjeno = (await prisma.squad.create({
    data: { name: `${marca}-X`, tribes: [AJENA] },
  })).id;

  for (const [i, sq] of [squadA, squadB, squadAjeno].entries()) {
    const rm = await prisma.roadmap.create({
      data: {
        name: `${marca}-rm-${i}`, year: 2099,
        quarter: (["Q1", "Q2", "Q3"] as const)[i], squadId: sq, status: "DRAFT",
      },
    });
    const pr = await prisma.project.create({
      data: { roadmapId: rm.id, name: `${marca}-pr-${i}` },
    });
    const tk = await prisma.task.create({
      data: { projectId: pr.id, title: `${marca}-tk-${i}` },
    });
    roadmapIds.push(rm.id);
    projectIds.push(pr.id);
    taskIds.push(tk.id);
  }
});

afterAll(async () => {
  await prisma.$executeRawUnsafe('DELETE FROM "Task" WHERE title LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE name LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE name LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE name LIKE $1', `${marca}%`);
});

const mios = (rows: { name: string }[]) =>
  rows.filter((r) => r.name.startsWith(marca)).map((r) => r.name).sort();

describe("una tribu abarca varios squads", () => {
  it("la tribu resuelve a todos sus squads, no a uno", async () => {
    const ids = await squadIdsOfTribe(MIA);
    expect(ids.sort()).toEqual([squadA, squadB].sort());
  });

  it("se ve el trabajo de los dos squads de la tribu, y no el de la otra", async () => {
    const scope = await scopeFor({ squadId: squadA });
    const ids = effectiveSquadIds(scope);

    expect(mios(await listProjects({ squadIds: ids }))).toEqual([
      `${marca}-pr-0`,
      `${marca}-pr-1`,
    ]);
    expect(mios(await listRoadmaps(ids))).toEqual([
      `${marca}-rm-0`,
      `${marca}-rm-1`,
    ]);
  });
});

describe("elegir acota, nunca amplía", () => {
  it("elegir un squad propio deja ver sólo ése", async () => {
    const scope = await scopeFor({ squadId: squadA }, squadA);
    expect(mios(await listProjects({ squadIds: effectiveSquadIds(scope) }))).toEqual([
      `${marca}-pr-0`,
    ]);
  });

  it("elegir uno ajeno se ignora: queda el límite de la tribu", async () => {
    /*
      Es la defensa contra editar la cookie a mano. Si la elección pudiera
      ampliar, el selector volvería a ser una preferencia con otro nombre.
    */
    const scope = await scopeFor({ squadId: squadA }, squadAjeno);
    expect(scope.activeSquadId).toBeNull();
    expect(mios(await listProjects({ squadIds: effectiveSquadIds(scope) }))).toEqual([
      `${marca}-pr-0`,
      `${marca}-pr-1`,
    ]);
  });
});

describe("los bordes del alcance", () => {
  it("la administración ve todo, y es por su rol", async () => {
    const scope = await scopeFor({ squadId: null, role: "ADMIN" });
    expect(effectiveSquadIds(scope)).toBeUndefined();
    expect(mios(await listProjects({ squadIds: effectiveSquadIds(scope) }))).toHaveLength(3);
  });

  it("sin squad no se ve nada, en vez de verlo todo", async () => {
    /*
      El caso que decide si el alcance es seguro, y el que cambió de signo: antes
      la ausencia significaba "sin límite", así que el permiso más amplio se
      otorgaba por no completar un campo. Un conjunto vacío tiene que filtrar y
      dejar todo afuera.
    */
    const scope = await scopeFor({ squadId: null });
    expect(effectiveSquadIds(scope)).toEqual([]);
    expect(mios(await listProjects({ squadIds: effectiveSquadIds(scope) }))).toEqual([]);
  });
});

/**
 * El límite de la tribu tiene que valer también cuando no se llega por el
 * listado. Los tres caminos de abajo estaban abiertos: pedían sesión y nada
 * más, así que con el id a mano —un enlace pegado en un chat, el historial del
 * navegador— se veía el trabajo de otra tribu entero.
 */
describe("entrar por el id no saltea el límite", () => {
  it("un proyecto ajeno no existe", async () => {
    const ids = effectiveSquadIds(await scopeFor({ squadId: squadA }));
    expect(await getProject(projectIds[0], ids)).not.toBeNull();
    expect(await getProject(projectIds[2], ids)).toBeNull();
  });

  it("un roadmap ajeno no existe", async () => {
    const ids = effectiveSquadIds(await scopeFor({ squadId: squadA }));
    expect(await getRoadmap(roadmapIds[1], ids)).not.toBeNull();
    expect(await getRoadmap(roadmapIds[2], ids)).toBeNull();
  });

  it("la ficha de una tarea ajena no se abre", async () => {
    const ids = effectiveSquadIds(await scopeFor({ squadId: squadA }));
    expect(await getTaskDetail(taskIds[0], ids)).not.toBeNull();
    expect(await getTaskDetail(taskIds[2], ids)).toBeNull();
  });

  it("la administración llega a todo, y es por su rol", async () => {
    const ids = effectiveSquadIds(await scopeFor({ squadId: null, role: "ADMIN" }));
    expect(await getProject(projectIds[2], ids)).not.toBeNull();
    expect(await getRoadmap(roadmapIds[2], ids)).not.toBeNull();
  });
});

/**
 * La exportación es una lectura más y tiene que acotar igual.
 *
 * Antes el alcance venía en la dirección y con un nombre que no existía en el
 * filtro (`squadId` contra `squadIds`), así que nunca llegaba: pedir el CSV a
 * secas devolvía el trabajo de todas las tribus.
 */
describe("las exportaciones acotan por tribu", () => {
  const propios = (rows: Record<string, string | number>[]) =>
    rows.filter((r) => String(r.name ?? r.title ?? "").startsWith(marca)).length;

  it("el dataset de proyectos deja afuera los de otra tribu", async () => {
    const ids = effectiveSquadIds(await scopeFor({ squadId: squadA }));
    const ds = await getExportDataset("projects", { squadIds: ids });
    expect(propios(ds.rows)).toBe(2);
  });

  it("el dataset de tareas deja afuera las de otra tribu", async () => {
    const ids = effectiveSquadIds(await scopeFor({ squadId: squadA }));
    const ds = await getExportDataset("tasks", { squadIds: ids });
    expect(propios(ds.rows)).toBe(2);
  });

  it("una tribu sin squads no exporta nada", async () => {
    const ds = await getExportDataset("projects", { squadIds: [] });
    expect(propios(ds.rows)).toBe(0);
  });

  it("sin alcance trae todo, que es por qué el alcance no puede venir del cliente", async () => {
    /*
      Es el estado en el que quedaba la ruta cuando el parámetro no coincidía.
      Que la ruta lo pase bien lo garantiza TypeScript: el objeto de filtros va
      literal en la llamada, así que un nombre que no existe es error de
      compilación y no un archivo con datos de más.
    */
    const ds = await getExportDataset("projects", {});
    expect(propios(ds.rows)).toBe(3);
  });
});

/**
 * La derivación de la tribu desde el squad, que reemplazó al campo propio.
 */
describe("la tribu se deriva del squad", () => {
  it("el squad abre hasta sus hermanos de tribu, no sólo hasta él mismo", async () => {
    const scope = await scopeFor({ squadId: squadA });
    expect(effectiveSquadIds(scope)?.sort()).toEqual([squadA, squadB].sort());
    expect(scope.tribe).toBe(MIA);
  });

  it("entrar por el squad hermano da el mismo alcance", async () => {
    // Es la prueba de que la unidad sigue siendo la tribu: dos personas de
    // squads distintos de la misma tribu ven exactamente lo mismo.
    const desdeA = effectiveSquadIds(await scopeFor({ squadId: squadA }));
    const desdeB = effectiveSquadIds(await scopeFor({ squadId: squadB }));
    expect(desdeA?.sort()).toEqual(desdeB?.sort());
  });

  it("un squad de otra tribu no alcanza a la mía", async () => {
    const scope = await scopeFor({ squadId: squadAjeno });
    expect(effectiveSquadIds(scope)).toEqual([squadAjeno]);
  });

  it("un squad que declara dos tribus ve las dos", async () => {
    /*
      `Squad.tribes` es un arreglo y el modelo lo admite. Que quien lo integre
      vea el trabajo de ambas es coherente con que la unidad de visibilidad sea
      la tribu; lo que NO puede es que se nombre una sola al azar.
    */
    const doble = await prisma.squad.create({
      data: { name: `${marca}-doble`, tribes: [MIA, AJENA] },
    });
    try {
      const scope = await scopeFor({ squadId: doble.id });
      const ids = effectiveSquadIds(scope) ?? [];
      expect(ids).toEqual(expect.arrayContaining([squadA, squadB, squadAjeno]));
      expect(scope.tribe).toBeNull();
    } finally {
      await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', doble.id);
    }
  });

  it("la administración no tiene techo, tenga squad o no", async () => {
    const conSquad = await scopeFor({ squadId: squadAjeno, role: "ADMIN" });
    expect(effectiveSquadIds(conSquad)).toBeUndefined();
  });
});
