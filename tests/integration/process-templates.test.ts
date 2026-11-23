// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { assertCan } from "@/lib/rbac/authorize";
import {
  saveTemplate,
  retireTemplate,
  deleteTemplate,
} from "@/modules/process-templates/service";
import {
  instantiateTemplate,
  tribesForProject,
} from "@/modules/process-templates/instantiate";
import type { TemplateNodeInput } from "@/modules/process-templates/validation";

const hasDb = Boolean(process.env.DATABASE_URL);
const tag = `ZZZTPL-${Date.now()}`;
const TRIBU = `${tag}-TRIBU`;
const TRIBU_AJENA = `${tag}-AJENA`;

const ids: Record<string, string> = {};

/**
 * Un proceso chico con la forma del NPI: tronco común y una etapa que se
 * ramifica por destino, con un país donde no aplica.
 */
const NODOS: TemplateNodeInput[] = [
  { key: "sc", kind: "PHASE", parentKey: null, name: "SUPPLY CHAIN" },
  {
    key: "eop",
    kind: "TASK",
    parentKey: "sc",
    name: "EOP",
    durationDays: 50,
    acceptanceCriteria: "- [ ] Producción terminada",
  },
  { key: "log", kind: "PHASE", parentKey: null, name: "LOGISTICS" },
  {
    key: "cb",
    kind: "TASK",
    parentKey: "log",
    name: "CB Test",
    perDestination: true,
    dependsOn: ["eop"],
    destinations: [
      { destination: "ARG", applies: true, durationDays: 30 },
      { destination: "MEX", applies: false },
      { destination: "COL", applies: false },
    ],
  },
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
  {
    key: "rts",
    kind: "TASK",
    parentKey: "log",
    name: "RTS",
    perDestination: true,
    durationDays: 1,
    dependsOn: ["eta"],
  },
];

describe.skipIf(!hasDb)("plantillas de proceso · integración", () => {
  beforeAll(async () => {
    const squad = await prisma.squad.create({
      data: { name: `${tag}-S`, tribes: [TRIBU] },
    });
    const ajeno = await prisma.squad.create({
      data: { name: `${tag}-SA`, tribes: [TRIBU_AJENA] },
    });
    ids.squad = squad.id;
    ids.squadAjeno = ajeno.id;

    const roadmap = await prisma.roadmap.create({
      data: { name: `${tag}-R`, year: 2097, quarter: "Q1", squadId: squad.id },
    });
    ids.roadmap = roadmap.id;

    const lead = await prisma.user.create({
      data: {
        email: `${tag}-lead@example.com`.toLowerCase(),
        role: "TECHNICAL_LEAD",
        squadId: squad.id,
      },
    });
    const ajena = await prisma.user.create({
      data: {
        email: `${tag}-ajena@example.com`.toLowerCase(),
        role: "TECHNICAL_LEAD",
        squadId: ajeno.id,
      },
    });
    const admin = await prisma.user.create({
      data: {
        email: `${tag}-admin@example.com`.toLowerCase(),
        role: "ADMIN",
        squadId: null,
      },
    });
    const dev = await prisma.user.create({
      data: {
        email: `${tag}-dev@example.com`.toLowerCase(),
        role: "DEVELOPER",
        squadId: squad.id,
      },
    });
    ids.lead = lead.id;
    ids.ajena = ajena.id;
    ids.admin = admin.id;
    ids.dev = dev.id;
  });

  afterAll(async () => {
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
      `DELETE FROM "Project" WHERE "roadmapId" = $1`,
      ids.roadmap
    );
    await prisma.$executeRawUnsafe(`DELETE FROM "Roadmap" WHERE id = $1`, ids.roadmap);
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ProcessTemplate" WHERE tribe IN ($1, $2)`,
      TRIBU,
      TRIBU_AJENA
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ActivityLog" WHERE "actorId" IN ($1,$2,$3,$4)`,
      ids.lead,
      ids.ajena,
      ids.admin,
      ids.dev
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "User" WHERE id IN ($1,$2,$3,$4)`,
      ids.lead,
      ids.ajena,
      ids.admin,
      ids.dev
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "Squad" WHERE id IN ($1,$2)`,
      ids.squad,
      ids.squadAjeno
    );
  });

  describe("alcance del catálogo", () => {
    const actor = (id: string, role: string) =>
      ({ id, email: "x@example.com", role }) as never;

    it("el Technical Lead define el proceso de su tribu", async () => {
      await expect(
        assertCan(actor(ids.lead, "TECHNICAL_LEAD"), "template:manage", {
          tribe: TRIBU,
        })
      ).resolves.toBeUndefined();
    });

    it("el Technical Lead de otra tribu no lo alcanza", async () => {
      // Misma respuesta que al leer algo ajeno: no existe, en vez de
      // "existe pero no podés". Decir que existe ya es información.
      await expect(
        assertCan(actor(ids.ajena, "TECHNICAL_LEAD"), "template:manage", {
          tribe: TRIBU,
        })
      ).rejects.toThrow(/does not exist/i);
    });

    it("el Administrador sin tribu puede sembrar el primer catálogo", async () => {
      // El caso real de la administración: la identidad que prepara el sistema
      // no pertenece a ninguna tribu. Sin esta excepción, la primera plantilla
      // no se podría crear nunca.
      await expect(
        assertCan(actor(ids.admin, "ADMIN"), "template:manage", { tribe: TRIBU })
      ).resolves.toBeUndefined();
    });

    it("el Developer no define el proceso, pero sí crea tareas", async () => {
      await expect(
        assertCan(actor(ids.dev, "DEVELOPER"), "template:manage", { tribe: TRIBU })
      ).rejects.toThrow();
      await expect(
        assertCan(actor(ids.dev, "DEVELOPER"), "task:create", {
          roadmapId: ids.roadmap,
        })
      ).resolves.toBeUndefined();
    });
  });

  describe("guardar y versionar", () => {
    it("la primera vez publica la versión 1", async () => {
      const r = await saveTemplate(
        { tribe: TRIBU, name: "NPI", nodes: NODOS },
        ids.lead
      );
      expect(r.version).toBe(1);
      ids.template = r.templateId;
      ids.v1 = r.versionId;
    });

    it("guardar de nuevo publica la 2 y deja la 1 intacta", async () => {
      const r = await saveTemplate(
        {
          templateId: ids.template,
          tribe: TRIBU,
          name: "NPI",
          nodes: [...NODOS, { key: "extra", kind: "PHASE", parentKey: null, name: "EXTRA" }],
        },
        ids.lead
      );
      expect(r.version).toBe(2);
      ids.v2 = r.versionId;

      const v1Nodos = await prisma.processTemplateNode.count({
        where: { versionId: ids.v1 },
      });
      expect(v1Nodos).toBe(NODOS.length);
    });

    it("rechaza una plantilla con un ciclo, sin dejar nada a medio guardar", async () => {
      const antes = await prisma.processTemplate.count({ where: { tribe: TRIBU } });
      await expect(
        saveTemplate(
          {
            tribe: TRIBU,
            name: "Con ciclo",
            nodes: [
              { key: "f", kind: "PHASE", parentKey: null, name: "F" },
              { key: "a", kind: "TASK", parentKey: "f", name: "A", dependsOn: ["b"] },
              { key: "b", kind: "TASK", parentKey: "f", name: "B", dependsOn: ["a"] },
            ],
          },
          ids.lead
        )
      ).rejects.toThrow();
      expect(await prisma.processTemplate.count({ where: { tribe: TRIBU } })).toBe(
        antes
      );
    });

    it("deja auditoría del alta", async () => {
      const log = await prisma.activityLog.findFirst({
        where: { entityType: "ProcessTemplate", entityId: ids.template },
        orderBy: { createdAt: "asc" },
      });
      expect(log?.actorId).toBe(ids.lead);
      expect(log?.newValue).toContain("NPI v1");
    });
  });

  describe("instanciar", () => {
    it("arma el árbol con las ramas por destino y las fechas encadenadas", async () => {
      const project = await prisma.project.create({
        data: {
          roadmapId: ids.roadmap,
          name: `${tag}-MINI-HPW`,
          destinations: ["ARG", "MEX", "COL"],
          plannedStart: new Date("2026-09-21T00:00:00.000Z"),
        },
      });
      ids.project = project.id;

      const r = await instantiateTemplate(project.id, ids.v1, ids.lead);
      expect(r.phases).toBe(2);

      const tareas = await prisma.task.findMany({
        where: { projectId: project.id },
        select: { title: true, code: true, startDate: true, dueDate: true },
      });

      // El ensayo CB abre una sola rama; el tránsito, tres.
      const titulos = tareas.map((t) => t.title);
      expect(titulos).toContain("CB Test · ARG");
      expect(titulos).not.toContain("CB Test · MEX");
      expect(titulos).toContain("ETA · ARG");
      expect(titulos).toContain("ETA · MEX");
      expect(titulos).toContain("ETA · COL");

      /*
        Cada destino sale en su propia fecha. Arranque 2026-09-21, producción
        termina a los 50 días, y de ahí salen 75, 55 y 66 días de tránsito más
        uno de RTS.

        `dueDate` es el **último día inclusive**, así que es un día menos que el
        offset de fin del planificador, donde el fin es exclusivo. Confundir las
        dos convenciones hacía que cada tarea ocupara un día de más y que la
        sucesora arrancara el mismo día en que terminaba la predecesora, con lo
        cual el Gantt marcaba todas las flechas en conflicto.
      */
      const fin = (titulo: string) =>
        tareas.find((t) => t.title === titulo)?.dueDate?.toISOString().slice(0, 10);
      expect(fin("RTS · ARG")).toBe("2027-01-24");
      expect(fin("RTS · MEX")).toBe("2027-01-04");
      expect(fin("RTS · COL")).toBe("2027-01-15");
      // Veinte días entre el primero y el último en salir a la venta, que es el
      // dato que hoy la planilla sólo deja ver comparando tres filas a mano.

      // Todas con código propio y sin repetir.
      const codigos = tareas.map((t) => t.code);
      expect(codigos.every(Boolean)).toBe(true);
      expect(new Set(codigos).size).toBe(codigos.length);
    });

    it("no carga horas estimadas: la capacidad no se mueve", async () => {
      const conHoras = await prisma.task.count({
        where: { projectId: ids.project, estimatedHours: { not: null } },
      });
      expect(conHoras).toBe(0);
    });

    it("registra con qué plantilla y versión nació", async () => {
      const p = await prisma.project.findFirst({
        where: { id: ids.project },
        select: { templateId: true, templateVersionId: true },
      });
      expect(p?.templateId).toBe(ids.template);
      expect(p?.templateVersionId).toBe(ids.v1);
    });

    it("traduce las dependencias rama contra rama del mismo destino", async () => {
      /*
        La dirección importa y es contraintuitiva: en `PRECEDES`, `taskId` es la
        **predecesora** y `dependsOnId` la sucesora, aunque el nombre del campo
        diga otra cosa. Lo fija el importador de ADO y lo lee así el Gantt.

        Esta prueba se escribió primero al revés —afirmando lo que el código
        hacía en vez de lo que el repo define— y por eso pasó con las flechas
        invertidas. Se dibujaban todas hacia atrás y en conflicto. Ahora fija la
        convención, no la implementación.
      */
      const rel = await prisma.taskRelation.findMany({
        where: { task: { projectId: ids.project }, kind: "PRECEDES" },
        select: {
          task: { select: { title: true } },
          dependsOn: { select: { title: true } },
        },
      });
      const pares = rel.map((r) => `${r.task.title} → ${r.dependsOn.title}`);
      expect(pares).toContain("ETA · MEX → RTS · MEX");
      expect(pares).not.toContain("ETA · ARG → RTS · MEX");

      // Y ninguna flecha puede apuntar hacia atrás en el tiempo: si la
      // predecesora terminara después de que arranca la sucesora, el Gantt la
      // marcaría en conflicto, que es exactamente lo que había que corregir.
      const conFechas = await prisma.taskRelation.findMany({
        where: { task: { projectId: ids.project }, kind: "PRECEDES" },
        select: {
          task: { select: { title: true, dueDate: true } },
          dependsOn: { select: { title: true, startDate: true } },
        },
      });
      /*
        El Gantt es más estricto que un simple `>`: dibuja la barra de la
        predecesora hasta el final de su `dueDate`, así que si la sucesora
        arranca **ese mismo día** ya considera que se pisan. Esta comparación
        tiene que ser la misma, o la prueba pasa en verde mientras la pantalla
        se llena de flechas rojas —que fue exactamente lo que pasó—.
      */
      const invertidas = conFechas.filter(
        (r) =>
          r.task.dueDate &&
          r.dependsOn.startDate &&
          r.task.dueDate >= r.dependsOn.startDate
      );
      expect(
        invertidas.map((r) => `${r.task.title} → ${r.dependsOn.title}`)
      ).toEqual([]);
    });

    it("rechaza una plantilla de una tribu que el proyecto no alcanza", async () => {
      const ajena = await saveTemplate(
        {
          tribe: TRIBU_AJENA,
          name: "Ajena",
          nodes: [{ key: "f", kind: "PHASE", parentKey: null, name: "F" }],
        },
        ids.admin
      );
      const p = await prisma.project.create({
        data: { roadmapId: ids.roadmap, name: `${tag}-P2` },
      });
      await expect(
        instantiateTemplate(p.id, ajena.versionId, ids.lead)
      ).rejects.toThrow(new RegExp(TRIBU_AJENA));
    });

    it("un proyecto sin destinos no ramifica nada", async () => {
      const p = await prisma.project.create({
        data: {
          roadmapId: ids.roadmap,
          name: `${tag}-SIN-DESTINOS`,
          plannedStart: new Date("2026-09-21T00:00:00.000Z"),
        },
      });
      await instantiateTemplate(p.id, ids.v1, ids.lead);
      const tareas = await prisma.task.findMany({
        where: { projectId: p.id },
        select: { title: true },
      });
      expect(tareas.map((t) => t.title).some((t) => t.includes("·"))).toBe(false);
    });
  });

  describe("alcance de la tribu del proyecto", () => {
    it("devuelve las tribus del squad del roadmap", async () => {
      expect(await tribesForProject(ids.project)).toEqual([TRIBU]);
    });

    it("un squad con varias tribus las alcanza a todas", async () => {
      await prisma.squad.update({
        where: { id: ids.squad },
        data: { tribes: [TRIBU, "OTRA"] },
      });
      expect(await tribesForProject(ids.project)).toEqual([TRIBU, "OTRA"]);
      await prisma.squad.update({
        where: { id: ids.squad },
        data: { tribes: [TRIBU] },
      });
    });
  });

  describe("retirar", () => {
    it("no toca los proyectos que nacieron de ella", async () => {
      const antes = await prisma.task.count({ where: { projectId: ids.project } });
      await retireTemplate(ids.template, ids.lead);

      const t = await prisma.processTemplate.findFirst({
        where: { id: ids.template },
        select: { retiredAt: true },
      });
      expect(t?.retiredAt).not.toBeNull();

      expect(await prisma.task.count({ where: { projectId: ids.project } })).toBe(
        antes
      );
      const p = await prisma.project.findFirst({
        where: { id: ids.project },
        select: { templateVersionId: true },
      });
      expect(p?.templateVersionId).toBe(ids.v1);
    });
  });

  describe("borrar", () => {
    it("no se puede borrar una plantilla de la que nació un proyecto", async () => {
      await expect(deleteTemplate(ids.template, ids.lead)).rejects.toThrow(
        /were created from this process/i
      );
      const t = await prisma.processTemplate.findFirst({
        where: { id: ids.template },
        select: { deletedAt: true },
      });
      expect(t?.deletedAt).toBeNull();
    });

    it("tampoco si el único proyecto que nació de ella está borrado", async () => {
      // Un proyecto borrado se puede restaurar, y restaurarlo contra una
      // plantilla que ya no existe deja el mismo agujero.
      await prisma.project.update({
        where: { id: ids.project },
        data: { deletedAt: new Date() },
      });
      await expect(deleteTemplate(ids.template, ids.lead)).rejects.toThrow(
        /were created from this process/i
      );
      await prisma.project.update({
        where: { id: ids.project },
        data: { deletedAt: null },
      });
    });

    it("una plantilla sin proyectos se borra, sale del catálogo y libera su nombre", async () => {
      const sola = await saveTemplate(
        {
          tribe: TRIBU,
          name: `${tag}-SOLA`,
          description: null,
          nodes: [
            { key: "f", kind: "PHASE", parentKey: null, name: "Fase" },
          ] as TemplateNodeInput[],
        },
        ids.lead
      );

      await deleteTemplate(sola.templateId, ids.lead);

      const t = await prisma.processTemplate.findFirst({
        where: { id: sola.templateId },
        select: { deletedAt: true },
      });
      expect(t?.deletedAt).not.toBeNull();

      // El único del nombre es parcial, así que el nombre vuelve a estar libre.
      const otra = await saveTemplate(
        {
          tribe: TRIBU,
          name: `${tag}-SOLA`,
          description: null,
          nodes: [
            { key: "f", kind: "PHASE", parentKey: null, name: "Fase" },
          ] as TemplateNodeInput[],
        },
        ids.lead
      );
      expect(otra.templateId).not.toBe(sola.templateId);
    });
  });

  describe("regresión: el alta sin plantilla no cambió", () => {
    it("un proyecto creado sin plantilla nace vacío y sin origen", async () => {
      const p = await prisma.project.create({
        data: { roadmapId: ids.roadmap, name: `${tag}-VACIO` },
      });
      expect(await prisma.phase.count({ where: { projectId: p.id } })).toBe(0);
      expect(await prisma.task.count({ where: { projectId: p.id } })).toBe(0);
      const row = await prisma.project.findFirst({
        where: { id: p.id },
        select: { templateId: true, templateVersionId: true, destinations: true },
      });
      expect(row?.templateId).toBeNull();
      expect(row?.templateVersionId).toBeNull();
      expect(row?.destinations).toEqual([]);
    });
  });
});
