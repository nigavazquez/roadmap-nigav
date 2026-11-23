import "server-only";
import type { Priority, ProjectStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { AppError, NotFoundError } from "@/lib/errors";
import { fromDateInput } from "@/lib/dates";
import { nextFreeKey, projectKeyFromName } from "@/lib/task-code";
import { parseCommitPeriod } from "@/lib/business";
import type { ProjectFormInput } from "./schema";

const AUDIT_FIELDS = [
  "name",
  "key",
  "status",
  "priority",
  "commitKind",
  "commitStart",
  "ownerId",
  "categoryId",
  "plannedStart",
  "plannedEnd",
  "actualStart",
  "actualEnd",
  "budgetPlanned",
  "budgetActual",
] as const;

function toData(input: ProjectFormInput) {
  // El esquema ya validó la forma; acá sólo se traduce a tipo y rango.
  const commit = input.commitPeriod ? parseCommitPeriod(input.commitPeriod) : null;
  return {
    roadmapId: input.roadmapId,
    name: input.name,
    description: input.description ?? null,
    categoryId: input.categoryId ?? null,
    ownerId: input.ownerId ?? null,
    status: input.status as ProjectStatus,
    priority: input.priority as Priority,
    commitKind: commit?.kind ?? null,
    commitStart: commit?.start ?? null,
    commitEnd: commit?.end ?? null,
    plannedStart: fromDateInput(input.plannedStart),
    plannedEnd: fromDateInput(input.plannedEnd),
    actualStart: fromDateInput(input.actualStart),
    actualEnd: fromDateInput(input.actualEnd),
    objective: input.objective ?? null,
    problem: input.problem ?? null,
    rationale: input.rationale ?? null,
    approach: input.approach ?? null,
    businessImpact: input.businessImpact ?? null,
    kpiName: input.kpiName ?? null,
    kpiTarget: input.kpiTarget ?? null,
    successCriteria: input.successCriteria ?? null,
    slaCommitment: input.slaCommitment ?? null,
    budgetNotApplicable: input.budgetNotApplicable,
    // Si el proyecto no requiere presupuesto, no se guardan montos.
    budgetPlanned: input.budgetNotApplicable ? null : (input.budgetPlanned ?? null),
    budgetActual: input.budgetNotApplicable ? null : (input.budgetActual ?? null),
    // Los destinos condicionan qué etapas se ramifican al instanciar, así que
    // tienen que estar guardados antes de que eso ocurra.
    destinations: input.destinations ?? [],
  };
}

/**
 * La clave del proyecto: la que pidieron, o una derivada del nombre.
 *
 * La unicidad es entre los proyectos vivos —índice único parcial, como el nombre
 * del squad—, así que borrar un proyecto libera su clave. Los códigos que sus
 * tareas ya tenían siguen siendo únicos: `allocateTaskCode` avanza el contador
 * si se topa con uno ocupado.
 *
 * Una clave escrita a mano que está tomada es un error que se informa; una
 * derivada del nombre se resuelve sola con un sufijo, porque nadie la pidió y
 * fallar por algo que el sistema eligió no le sirve a quien está creando el
 * proyecto.
 */
async function resolveProjectKey(
  pedida: string | undefined,
  name: string,
  excluirId?: string
): Promise<string> {
  const vivas = await prisma.project.findMany({
    where: { NOT: { key: null }, ...(excluirId ? { id: { not: excluirId } } : {}) },
    select: { key: true },
  });
  const tomadas = vivas
    .map((p) => p.key)
    .filter((k): k is string => !!k);

  if (pedida) {
    if (tomadas.includes(pedida)) {
      throw new AppError(
        "CONFLICT",
        `The key ${pedida} is already used by another project. Pick a different one.`,
        409
      );
    }
    return pedida;
  }
  return nextFreeKey(projectKeyFromName(name), tomadas);
}

export async function createProject(
  input: ProjectFormInput,
  actorId: string | null
) {
  const data = toData(input);
  const key = await resolveProjectKey(input.key, input.name);
  const project = await prisma.project.create({
    data: {
      ...data,
      key,
      // El responsable principal queda además registrado en el equipo.
      members: data.ownerId ? { create: { userId: data.ownerId } } : undefined,
    },
  });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Project",
    entityId: project.id,
    newValue: project.name,
  });

  /*
    Sin plantilla elegida no pasa nada más: el proyecto nace vacío, que es el
    camino de siempre y el único que existe para una tribu sin catálogo.

    Con plantilla, el árbol se arma acá y no en la acción para que cualquier
    superficie que cree proyectos —la aplicación, el servidor MCP, un script—
    obtenga el mismo resultado sin tener que acordarse de instanciar.
  */
  if (input.templateVersionId) {
    const { instantiateTemplate } = await import(
      "@/modules/process-templates/instantiate"
    );
    await instantiateTemplate(project.id, input.templateVersionId, actorId);
  }

  return project;
}

export async function updateProject(
  id: string,
  input: ProjectFormInput,
  actorId: string | null,
  opts: { bypassCriticalCheck?: boolean } = {}
) {
  const before = await prisma.project.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The project does not exist.");

  // Regla: no completar un proyecto con tareas críticas abiertas (salvo admin).
  const isCompleting =
    input.status === "COMPLETED" && before.status !== "COMPLETED";
  if (isCompleting && !opts.bypassCriticalCheck) {
    const openCritical = await prisma.task.count({
      where: {
        projectId: id,
        priority: "CRITICAL",
        status: { notIn: ["COMPLETED", "CANCELLED"] },
      },
    });
    if (openCritical > 0) {
      throw new AppError(
        "CONFLICT",
        `Cannot complete the project: it has ${openCritical} open critical task(s). An administrator can force the close.`,
        409
      );
    }
  }

  /*
    La clave sólo se toca si vino en el formulario: no mandarla deja la que
    está, en vez de dejar al proyecto sin con qué numerar sus tareas. Cambiarla
    no renumera nada —el código de una tarea se congela al crearla—, así que el
    proyecto queda con dos prefijos y el formulario lo avisa antes.
  */
  const key =
    input.key && input.key !== before.key
      ? await resolveProjectKey(input.key, input.name, id)
      : (before.key ?? (await resolveProjectKey(undefined, input.name, id)));

  const after = await prisma.project.update({
    where: { id },
    data: { ...toData(input), key },
  });

  await logChanges({
    actorId,
    entityType: "Project",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteProject(id: string, actorId: string | null) {
  const before = await prisma.project.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The project does not exist.");

  await prisma.project.delete({ where: { id } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Project",
    entityId: id,
    oldValue: before.name,
  });
}

// --- Equipo del proyecto --------------------------------------------------

/**
 * Suma a alguien al equipo del proyecto.
 *
 * Ya no lleva rol: la membresía registra quién trabaja acá —para asignarle
 * tareas y para avisarle— y no habilita nada. Lo que puede cada uno lo dice su
 * rol global. `updateProjectMemberRole` se fue con el rol que actualizaba.
 */
export async function addProjectMember(
  projectId: string,
  userId: string,
  actorId: string | null
) {
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId, userId } },
    update: {},
    create: { projectId, userId },
  });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "Project",
    entityId: projectId,
    field: "member",
    newValue: userId,
  });
}

export async function removeProjectMember(
  projectId: string,
  userId: string,
  actorId: string | null
) {
  await prisma.projectMember.delete({
    where: { projectId_userId: { projectId, userId } },
  });
  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "Project",
    entityId: projectId,
    field: "member",
    oldValue: userId,
  });
}
