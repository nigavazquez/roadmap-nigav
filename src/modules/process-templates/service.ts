import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { TRIBES } from "@/config/squads";
import { squadIdsOfTribe } from "@/lib/scope";
import { INCLUYENDO_ELIMINADOS } from "@/lib/identity";
import { validateTemplate, type TemplateInput } from "./validation";

/**
 * Si vale la pena escribir una plantilla para esta tribu.
 *
 * Dos fuentes, y alcanza con una:
 *
 * - **El catálogo curado** de `src/config/squads.ts`, que permite escribir el
 *   proceso de una tribu antes de que tenga squads cargados.
 * - **Lo que los squads declaran**, porque `Squad.tribes` admite texto libre: un
 *   squad con una tribu fuera del catálogo es real y tiene que poder tener su
 *   proceso.
 *
 * Lo que queda afuera es el typo: "Producto" no está en el catálogo y ningún
 * squad lo declara, así que una plantilla con esa tribu no se le ofrecería
 * nunca a nadie. Eso es lo que este chequeo evita.
 */
async function assertTribeExists(tribe: string): Promise<void> {
  if (TRIBES.includes(tribe)) return;
  const squads = await squadIdsOfTribe(tribe);
  if (squads.length > 0) return;
  throw new ValidationError(
    `No tribe is called "${tribe}": it is not in the catalogue and no squad declares it. A template like that is offered to nobody.`
  );
}

/**
 * El catálogo de procesos de una tribu.
 *
 * Dos piezas que resuelven cosas distintas y van juntas:
 *
 * - **La versión** es lo que permite comparar. Guardar cambios publica una
 *   versión nueva y deja la anterior intacta, porque hay proyectos que la
 *   referencian. Sin esto, un proyecto que se apartó del proceso sería
 *   indistinguible de uno que corrió una versión anterior.
 * - **La copia al instanciar** —en `instantiate.ts`— es lo que permite que el
 *   proyecto se edite. Referenciar la plantilla en vivo movería los proyectos
 *   en vuelo cada vez que alguien corrige una duración, que es exactamente la
 *   falla del Excel que este cambio vino a cerrar.
 */

export type SaveTemplateResult = {
  templateId: string;
  versionId: string;
  version: number;
};

/**
 * Crea una plantilla o publica una versión nueva de una existente.
 *
 * La validación corre acá y no al instanciar: una plantilla inválida
 * descubierta tarde deja un proyecto a medio crear, y el error le llega a quien
 * no puede arreglarlo.
 */
export async function saveTemplate(
  input: TemplateInput & { templateId?: string },
  actorId: string | null
): Promise<SaveTemplateResult> {
  const issues = validateTemplate(input);
  if (issues.length > 0) {
    throw new ValidationError(
      `The template has ${issues.length} ${issues.length === 1 ? "problema" : "problemas"} to resolve before it can be saved.`,
      issues
    );
  }
  await assertTribeExists(input.tribe);

  return prisma.$transaction(async (tx) => {
    let templateId = input.templateId ?? null;
    let previousName: string | null = null;

    if (templateId) {
      const existing = await tx.processTemplate.findFirst({
        where: { id: templateId, deletedAt: null },
        select: { id: true, name: true, tribe: true },
      });
      if (!existing) throw new NotFoundError("Template not found.");
      previousName = existing.name;

      await tx.processTemplate.update({
        where: { id: templateId },
        data: {
          name: input.name,
          description: input.description ?? null,
          // La tribu no se mueve: una plantilla que cambia de tribu dejaría
          // huérfanos a los proyectos que nacieron de ella en la anterior.
        },
      });
    } else {
      const created = await tx.processTemplate.create({
        data: {
          tribe: input.tribe,
          name: input.name,
          description: input.description ?? null,
        },
        select: { id: true },
      });
      templateId = created.id;
    }

    const last = await tx.processTemplateVersion.findFirst({
      where: { templateId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const version = (last?.version ?? 0) + 1;

    const versionRow = await tx.processTemplateVersion.create({
      data: { templateId, version, publishedById: actorId },
      select: { id: true },
    });

    // Los nodos se crean de a uno para poder mapear clave local → id, que es lo
    // que después resuelve padres y dependencias. Son decenas de filas, no
    // miles: `createMany` ahorraría poco y no devuelve los ids.
    const idByKey = new Map<string, string>();
    for (const node of input.nodes) {
      const row = await tx.processTemplateNode.create({
        data: {
          versionId: versionRow.id,
          kind: node.kind,
          order: input.nodes.indexOf(node),
          name: node.name,
          description: node.description ?? null,
          owner: node.owner ?? null,
          durationDays: node.durationDays ?? null,
          acceptanceCriteria: node.acceptanceCriteria ?? null,
          perDestination: node.perDestination ?? false,
        },
        select: { id: true },
      });
      idByKey.set(node.key, row.id);
    }

    for (const node of input.nodes) {
      const id = idByKey.get(node.key)!;

      if (node.parentKey) {
        await tx.processTemplateNode.update({
          where: { id },
          data: { parentId: idByKey.get(node.parentKey) ?? null },
        });
      }

      for (const d of node.destinations ?? []) {
        await tx.processTemplateNodeDestination.create({
          data: {
            nodeId: id,
            destination: d.destination,
            applies: d.applies,
            durationDays: d.durationDays ?? null,
          },
        });
      }

      for (const dep of node.dependsOn ?? []) {
        const dependsOnId = idByKey.get(dep);
        if (!dependsOnId) continue;
        await tx.processTemplateDependency.create({
          data: { nodeId: id, dependsOnId },
        });
      }
    }

    await logActivity({
      actorId,
      action: input.templateId ? "UPDATE" : "CREATE",
      entityType: "ProcessTemplate",
      entityId: templateId,
      field: "version",
      oldValue: input.templateId ? (previousName ?? null) : null,
      newValue: `${input.name} v${version}`,
    });

    return { templateId, versionId: versionRow.id, version };
  });
}

/**
 * Retira una plantilla del catálogo.
 *
 * Deja de ofrecerse al crear proyectos y no toca los que nacieron de ella, que
 * conservan su árbol y su origen. Retirar no es borrar: el proyecto tiene que
 * poder seguir diciendo con qué versión nació aunque el proceso ya no se use.
 */
export async function retireTemplate(
  templateId: string,
  actorId: string | null
): Promise<void> {
  const template = await prisma.processTemplate.findFirst({
    where: { id: templateId, deletedAt: null },
    select: { id: true, name: true, retiredAt: true },
  });
  if (!template) throw new NotFoundError("Template not found.");
  if (template.retiredAt) return;

  await prisma.processTemplate.update({
    where: { id: templateId },
    data: { retiredAt: new Date() },
  });

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "ProcessTemplate",
    entityId: templateId,
    field: "retiredAt",
    oldValue: null,
    newValue: template.name,
  });
}

/**
 * Borra una plantilla del catálogo, y sólo si nada nació de ella.
 *
 * Retirar y borrar responden a cosas distintas. Se retira el proceso que se usó
 * y se reemplaza: su definición sigue haciendo falta, porque es lo que explica
 * de qué están hechos los proyectos que salieron de él. Se borra lo que nunca
 * llegó a usarse —una prueba, un borrador, un nombre equivocado—.
 *
 * Por eso la condición no es el rol sino la dependencia: quien conduce la tribu
 * tiene el permiso y aun así no puede borrar un proceso con proyectos. No es
 * desconfianza, es que el daño sería silencioso — los proyectos no se rompen
 * hoy, se vuelven inexplicables dentro de seis meses.
 *
 * Se cuentan también los proyectos borrados lógicamente: uno se puede restaurar,
 * y restaurarlo contra una plantilla que ya no existe deja el mismo agujero.
 *
 * El borrado es lógico, y el único del nombre es parcial —`WHERE "deletedAt" IS
 * NULL`—, así que el nombre queda libre para una plantilla nueva.
 */
export async function deleteTemplate(
  templateId: string,
  actorId: string | null
): Promise<void> {
  const template = await prisma.processTemplate.findFirst({
    where: { id: templateId, deletedAt: null },
    select: { id: true, name: true },
  });
  if (!template) throw new NotFoundError("Template not found.");

  const nacidos = await prisma.project.count({
    where: { templateId, deletedAt: INCLUYENDO_ELIMINADOS },
  });
  if (nacidos > 0) {
    throw new ValidationError(
      `${nacidos} project(s) were created from this process, and its definition is what explains what they are made of. Retire it instead: it stops being offered for new projects and the existing ones keep their origin.`
    );
  }

  await prisma.processTemplate.update({
    where: { id: templateId },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "ProcessTemplate",
    entityId: templateId,
    field: "deletedAt",
    oldValue: template.name,
    newValue: null,
  });
}

/** Vuelve a ofrecer una plantilla retirada. */
export async function restoreTemplate(
  templateId: string,
  actorId: string | null
): Promise<void> {
  const template = await prisma.processTemplate.findFirst({
    where: { id: templateId, deletedAt: null },
    select: { id: true, name: true, retiredAt: true },
  });
  if (!template) throw new NotFoundError("Template not found.");
  if (!template.retiredAt) return;

  await prisma.processTemplate.update({
    where: { id: templateId },
    data: { retiredAt: null },
  });

  await logActivity({
    actorId,
    action: "RESTORE",
    entityType: "ProcessTemplate",
    entityId: templateId,
    field: "retiredAt",
    oldValue: template.name,
    newValue: null,
  });
}
