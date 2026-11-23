import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { MAX_TASK_TAGS } from "@/config/tasks";
import { parseTagNames } from "@/lib/tags";

/**
 * El squad al que pertenece el catálogo de una tarea.
 *
 * No hay `squadId` en la tarea: sale del roadmap de su proyecto, con el mismo
 * recorrido que hace `taskScope` para acotar las lecturas. Que el catálogo siga
 * ese camino es lo que hace que las etiquetas que se ofrecen sean las del mismo
 * alcance que el trabajo que se ve.
 */
async function squadOfTask(taskId: string): Promise<string> {
  const task = await prisma.task.findFirst({
    where: { id: taskId },
    select: { project: { select: { roadmap: { select: { squadId: true } } } } },
  });
  if (!task) throw new NotFoundError("The task does not exist.");
  return task.project.roadmap.squadId;
}

/**
 * Devuelve las etiquetas del squad para los nombres dados, creando las que no
 * estén.
 *
 * El alta por tipeo es el punto: quien tiene permiso de escritura crea una
 * etiqueta escribiéndola, sin pedirle a nadie que la dé de alta antes. Lo que
 * evita el desorden no es una administración previa sino el `slug`: dos grafías
 * de la misma palabra caen en la misma fila.
 *
 * El `name` sólo se escribe al crear. Si la etiqueta ya existe, se conserva la
 * forma con la que se la escribió la primera vez en vez de dejar que la última
 * escritura le cambie la cara a todas las tareas que ya la tenían.
 */
export async function resolveOrCreateTags(
  squadId: string,
  names: string[]
): Promise<{ id: string; name: string; slug: string }[]> {
  const parsed = parseTagNames(names);
  if (parsed.length > MAX_TASK_TAGS) {
    throw new ValidationError(
      `A task allows at most ${MAX_TASK_TAGS} tags.`,
      { tags: [`Max ${MAX_TASK_TAGS} tags.`] }
    );
  }
  if (parsed.length === 0) return [];

  const existentes = await prisma.tag.findMany({
    where: { squadId, slug: { in: parsed.map((t) => t.slug) } },
    select: { id: true, name: true, slug: true },
  });
  const porSlug = new Map(existentes.map((t) => [t.slug, t]));

  const faltantes = parsed.filter((t) => !porSlug.has(t.slug));
  for (const t of faltantes) {
    // `upsert` y no `create`: dos personas etiquetando lo mismo a la vez es un
    // caso real, y el índice único rechazaría el segundo alta.
    const creada = await prisma.tag.upsert({
      where: { squadId_slug: { squadId, slug: t.slug } },
      update: {},
      create: { squadId, name: t.name, slug: t.slug },
      select: { id: true, name: true, slug: true },
    });
    porSlug.set(t.slug, creada);
  }

  // Se devuelve en el orden en que llegaron: es el que la persona eligió.
  return parsed.map((t) => porSlug.get(t.slug)!);
}

/**
 * Deja la tarea con exactamente estas etiquetas.
 *
 * Reemplaza en vez de sumar porque es lo que hace el control de la interfaz —se
 * ve el juego completo y se agrega o se quita sobre él— y lo que hace el campo
 * de una herramienta del asistente. Sumar obligaría a una segunda operación
 * para quitar, y a que las dos puntas se acuerden de llamarla.
 *
 * Las etiquetas que quedan sin ninguna tarea **no se borran**: el catálogo es el
 * vocabulario del squad, no la lista de lo que está en uso hoy.
 */
export async function setTaskTags(
  taskId: string,
  names: string[],
  actorId: string | null
): Promise<{ id: string; name: string; slug: string }[]> {
  const squadId = await squadOfTask(taskId);
  const tags = await resolveOrCreateTags(squadId, names);

  const antes = await prisma.taskTag.findMany({
    where: { taskId },
    select: { tag: { select: { name: true, slug: true } } },
  });

  const ids = tags.map((t) => t.id);
  await prisma.$transaction([
    prisma.taskTag.deleteMany({
      where: { taskId, ...(ids.length ? { tagId: { notIn: ids } } : {}) },
    }),
    prisma.taskTag.createMany({
      data: ids.map((tagId) => ({ taskId, tagId })),
      skipDuplicates: true,
    }),
  ]);

  const antesTexto = antes
    .map((t) => t.tag.name)
    .sort((a, b) => a.localeCompare(b, "es"))
    .join(", ");
  const despuesTexto = tags
    .map((t) => t.name)
    .sort((a, b) => a.localeCompare(b, "es"))
    .join(", ");
  if (antesTexto !== despuesTexto) {
    await logActivity({
      actorId,
      action: "UPDATE",
      entityType: "Task",
      entityId: taskId,
      field: "tags",
      oldValue: antesTexto || null,
      newValue: despuesTexto || null,
    });
  }

  return tags;
}
