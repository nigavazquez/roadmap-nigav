import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { allocateTaskCode } from "@/lib/task-code";
import { recomputeProject } from "@/modules/tasks/service";
import { MAX_SUBTASKS } from "@/config/tasks";
import { addDays, expandTemplate, scheduleForward } from "./plan";
import type { TemplateNodeInput } from "./validation";

/**
 * Instanciar una plantilla en un proyecto.
 *
 * Produce una **copia**: las fases y tareas son del proyecto y se editan, se
 * borran y se amplían sin tocar la plantilla. Y editar la plantilla no mueve los
 * proyectos ya creados, que es la regla que impide reproducir adentro de Roadmap IT la
 * deriva que tenía el Excel.
 */

export type InstantiateResult = {
  phases: number;
  tasks: number;
  templateId: string;
  templateName: string;
  version: number;
};

/**
 * Las tribus que alcanzan a un proyecto: `proyecto → roadmap → squad → tribes`.
 *
 * Se deriva y no se declara, igual que la visibilidad. Un squad puede atender
 * varias tribus —la spec lo contempla— y en ese caso el proyecto alcanza a
 * todas.
 */
export async function tribesForProject(projectId: string): Promise<string[]> {
  const project = await prisma.project.findFirst({
    where: { id: projectId },
    select: { roadmap: { select: { squad: { select: { tribes: true } } } } },
  });
  if (!project) throw new NotFoundError("Project not found.");
  return project.roadmap?.squad?.tribes ?? [];
}

export async function instantiateTemplate(
  projectId: string,
  templateVersionId: string,
  actorId: string | null
): Promise<InstantiateResult> {
  const project = await prisma.project.findFirst({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      destinations: true,
      plannedStart: true,
      templateVersionId: true,
    },
  });
  if (!project) throw new NotFoundError("Project not found.");

  const version = await prisma.processTemplateVersion.findFirst({
    where: { id: templateVersionId },
    select: {
      id: true,
      version: true,
      template: { select: { id: true, name: true, tribe: true, deletedAt: true } },
      nodes: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          kind: true,
          parentId: true,
          name: true,
          description: true,
          owner: true,
          durationDays: true,
          acceptanceCriteria: true,
          perDestination: true,
          destinations: {
            select: { destination: true, applies: true, durationDays: true },
          },
          dependsOn: { select: { dependsOnId: true } },
        },
      },
    },
  });
  if (!version || version.template.deletedAt) {
    throw new NotFoundError("Template not found.");
  }

  const tribes = await tribesForProject(projectId);
  if (!tribes.includes(version.template.tribe)) {
    throw new ValidationError(
      `Template "${version.template.name}" belongs to tribe ${version.template.tribe}, and this project does not reach it.`
    );
  }

  const destinations = project.destinations ?? [];
  if (destinations.length > MAX_SUBTASKS) {
    throw new ValidationError(
      `The project declares ${destinations.length} destinations, and a stage allows at most ${MAX_SUBTASKS} branches.`
    );
  }

  // Los nodos guardados usan ids; el planificador trabaja con claves locales.
  const nodes: TemplateNodeInput[] = version.nodes.map((n) => ({
    key: n.id,
    kind: n.kind,
    parentKey: n.parentId,
    name: n.name,
    description: n.description,
    owner: n.owner,
    durationDays: n.durationDays,
    acceptanceCriteria: n.acceptanceCriteria,
    perDestination: n.perDestination,
    destinations: n.destinations.map((d) => ({
      destination: d.destination,
      applies: d.applies,
      durationDays: d.durationDays,
    })),
    dependsOn: n.dependsOn.map((d) => d.dependsOnId),
  }));

  const items = expandTemplate({ nodes, destinations });
  const schedule = scheduleForward(items);
  const start = project.plannedStart ?? null;

  /*
    El planificador trabaja con offsets donde el fin es **exclusivo**: una tarea
    de 14 días que arranca en el 0 termina en el 14, y su sucesora arranca ahí
    mismo. Eso hace que la aritmética de encadenar sea una suma y nada más.

    `dueDate`, en cambio, es el **último día inclusive**: así lo dibuja el Gantt
    y así lo lee el resto de la aplicación. Traducir de uno a otro es restar un
    día, y no hacerlo tenía dos consecuencias visibles: cada tarea ocupaba un
    día de más, y como la sucesora arrancaba el mismo día en que terminaba la
    predecesora, el Gantt marcaba **todas** las flechas en conflicto.

    El máximo cubre a las tareas sin duración —los contenedores de una etapa
    ramificada—, que si no terminarían un día antes de empezar.
  */
  const fechas = (id: string) => {
    if (!start) return { startDate: null, dueDate: null };
    const span = schedule.get(id);
    if (!span) return { startDate: null, dueDate: null };
    return {
      startDate: addDays(start, span.start),
      dueDate: addDays(start, Math.max(span.end - 1, span.start)),
    };
  };

  // Todo o nada: un proyecto con 30 de 47 tareas es peor que uno vacío, porque
  // nadie sabe cuáles faltan.
  const result = await prisma.$transaction(async (tx) => {
    const phaseIdByKey = new Map<string, string>();
    const taskIdByKey = new Map<string, string>();

    let phaseCount = 0;
    for (const item of items) {
      if (item.kind !== "PHASE") continue;
      const row = await tx.phase.create({
        data: {
          projectId,
          name: item.name,
          description: item.description,
          order: phaseCount,
        },
        select: { id: true },
      });
      phaseIdByKey.set(item.id, row.id);
      phaseCount += 1;
    }

    let taskCount = 0;
    for (const item of items) {
      if (item.kind === "PHASE") continue;

      // La subtarea hereda la fase de su padre, como en el alta normal.
      const parentTaskId = item.parentId ? taskIdByKey.get(item.parentId) : null;
      const phaseId = item.parentId
        ? (phaseIdByKey.get(item.parentId) ??
          (await tx.task.findFirst({
            where: { id: parentTaskId ?? "" },
            select: { phaseId: true },
          }))?.phaseId ??
          null)
        : null;

      const { startDate, dueDate } = fechas(item.id);
      const code = await allocateTaskCode(tx, projectId);

      const row = await tx.task.create({
        data: {
          projectId,
          phaseId,
          parentId: parentTaskId ?? null,
          code,
          title: item.name,
          description: item.description,
          acceptanceCriteria: item.acceptanceCriteria,
          startDate,
          dueDate,
          // El primer plan es el compromiso, igual que en el alta normal.
          baselineStart: startDate,
          baselineEnd: dueDate,
          // Sin `estimatedHours` a propósito: la plantilla carga duración, que
          // es tiempo transcurrido, y no esfuerzo. Cargar 45 días de espera de
          // un laboratorio como horas saturaría el semáforo de capacidad con
          // trabajo que nadie está haciendo.
        },
        select: { id: true },
      });
      taskIdByKey.set(item.id, row.id);
      taskCount += 1;
    }

    // Las dependencias se crean después del árbol entero: una tarea puede
    // depender de otra que viene más adelante en el orden de la plantilla.
    for (const item of items) {
      const sucesora = taskIdByKey.get(item.id);
      if (!sucesora) continue;
      for (const dep of item.dependsOn) {
        const predecesora = taskIdByKey.get(dep);
        if (!predecesora) continue;
        /*
          Ojo con la dirección: en `PRECEDES`, **`taskId` es la predecesora** y
          `dependsOnId` la sucesora, aunque el nombre del segundo campo sugiera
          lo contrario. Lo fija el importador de ADO —"Dependency-Forward apunta
          al sucesor: el origen precede al destino"— y lo lee así el Gantt, que
          dibuja la flecha saliendo de `taskId`.

          Escribirlo al revés no falla en ninguna escritura: el árbol queda
          igual y las fechas también. Lo único que cambia es que el Gantt dibuja
          todas las flechas hacia atrás y las marca en conflicto, porque la que
          cree sucesora empieza mucho antes de que termine la otra.
        */
        await tx.taskRelation.create({
          data: {
            taskId: predecesora,
            dependsOnId: sucesora,
            kind: "PRECEDES",
          },
        });
      }
    }

    await tx.project.update({
      where: { id: projectId },
      data: {
        templateId: version.template.id,
        templateVersionId: version.id,
      },
    });

    return { phases: phaseCount, tasks: taskCount };
  });

  // Fuera de la transacción y una sola vez, no por tarea: instanciar 47 tareas
  // dispararía 47 recálculos del mismo proyecto.
  await recomputeProject(projectId);

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Project",
    entityId: projectId,
    field: "templateVersionId",
    oldValue: project.templateVersionId,
    newValue: `${version.template.name} v${version.version}`,
  });

  return {
    ...result,
    templateId: version.template.id,
    templateName: version.template.name,
    version: version.version,
  };
}
