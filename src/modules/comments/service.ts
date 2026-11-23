import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { SIGNED_IN_WHERE } from "@/lib/signed-in";
import { notifyMany, notifyProjectLeads } from "@/modules/notifications/service";
import { parseMentions, type CommentFormInput } from "./schema";

/**
 * Sobre qué se comentó. Un comentario cuelga de un proyecto o de una tarea, y
 * nunca de los dos: el destino decide a quién se le avisa y a dónde vuelve el
 * enlace de la notificación.
 */
export type CommentTarget =
  | { kind: "project"; projectId: string }
  | { kind: "task"; taskId: string };

/**
 * A quién se puede mencionar.
 *
 * Es la **tribu**, no los miembros del proyecto. Se midió antes de decidirlo: el
 * único proyecto real del padrón tiene un miembro, así que con `ProjectMember`
 * como universo escribir `@alguien` no habría encontrado a nadie y la función
 * habría fallado en silencio.
 *
 * Además es el criterio coherente con el resto de la aplicación. La línea que
 * importa no es "¿está en este proyecto?" sino "¿puede ver esto?", que es la
 * misma que decide todo lo demás. El trabajo cruza proyectos; la visibilidad no
 * cruza tribus.
 */
async function mentionableUsers(squadIds: string[] | null) {
  return prisma.user.findMany({
    where: {
      isActive: true,
      ...SIGNED_IN_WHERE,
      ...(squadIds ? { squadId: { in: squadIds } } : {}),
    },
    select: { id: true, name: true, email: true },
  });
}

/** El proyecto del que cuelga el destino, para resolver a quién avisarle. */
async function projectOf(target: CommentTarget): Promise<string> {
  if (target.kind === "project") return target.projectId;
  const task = await prisma.task.findFirst({
    where: { id: target.taskId },
    select: { projectId: true },
  });
  if (!task) throw new NotFoundError("The task does not exist.");
  return task.projectId;
}

/**
 * Publica un comentario de una persona sobre un proyecto o una tarea.
 *
 * Un solo camino para los dos destinos y no dos funciones gemelas: lo único que
 * cambia es de qué cuelga y a dónde apunta el aviso. Duplicarlo habría
 * garantizado que en algún momento una de las dos se quede sin un arreglo que la
 * otra sí recibió.
 */
export async function createComment(
  target: CommentTarget,
  input: CommentFormInput,
  authorId: string,
  /** Alcance de quien escribe: acota a quién puede mencionar. `null` = sin límite. */
  squadIds: string[] | null
) {
  const projectId = await projectOf(target);
  const mentioned = parseMentions(
    input.content,
    await mentionableUsers(squadIds)
  );

  const comment = await prisma.comment.create({
    data: {
      projectId: target.kind === "project" ? target.projectId : null,
      taskId: target.kind === "task" ? target.taskId : null,
      parentId: input.parentId ?? null,
      content: input.content,
      authorId,
      kind: "HUMAN",
      mentions: mentioned,
    },
  });

  const preview = input.content.slice(0, 140);
  const entityType = target.kind === "project" ? "Project" : "Task";
  const entityId = target.kind === "project" ? target.projectId : target.taskId;

  await notifyProjectLeads(
    projectId,
    {
      type: "NEW_COMMENT",
      title:
        target.kind === "project"
          ? "New comment on a project"
          : "New comment on a task",
      body: preview,
      entityType,
      entityId,
    },
    authorId
  );

  /*
    Al responsable de la tarea también, que es quien más necesita enterarse y no
    necesariamente lidera el proyecto.
  */
  if (target.kind === "task") {
    const owners = await prisma.taskAssignee.findMany({
      where: { taskId: target.taskId, isOwner: true },
      select: { userId: true },
    });
    await notifyMany(
      owners.map((o) => o.userId),
      {
        type: "NEW_COMMENT",
        title: "New comment on your task",
        body: preview,
        entityType,
        entityId,
      },
      authorId
    );
  }

  await notifyMany(
    mentioned,
    {
      type: "NEW_COMMENT",
      title: "You were mentioned in a comment",
      body: preview,
      entityType,
      entityId,
    },
    authorId
  );

  await logActivity({
    actorId: authorId,
    action: "COMMENT",
    entityType,
    entityId,
    newValue: preview,
  });

  return comment;
}

/**
 * Deja una entrada en la bitácora de una tarea, a nombre de quien opera el
 * asistente.
 *
 * Tres diferencias con un comentario, y las tres son lo que la vuelve un
 * registro y no una segunda conversación:
 *
 *  - **No notifica.** Un asistente que recorre veinte tareas dejaría veinte
 *    avisos. Es el mismo criterio por el que el servidor MCP tiene los correos
 *    apagados por omisión.
 *  - **No admite respuestas ni menciones.** Si hay algo que discutir sobre lo
 *    que dice, eso es un comentario, que para eso está la otra solapa.
 *  - **No se edita ni se borra** (ver `deleteComment`). Un registro corregible
 *    no sirve para reconstruir qué hizo el agente y cuándo.
 */
export async function createAgentLogEntry(
  taskId: string,
  content: string,
  authorId: string
) {
  const task = await prisma.task.findFirst({
    where: { id: taskId },
    select: { id: true },
  });
  if (!task) throw new NotFoundError("The task does not exist.");

  const entry = await prisma.comment.create({
    data: {
      taskId,
      content,
      authorId,
      kind: "AGENT",
      mentions: [],
    },
  });

  // Sí queda auditoría: que no interrumpa no significa que no deje rastro.
  await logActivity({
    actorId: authorId,
    action: "COMMENT",
    entityType: "Task",
    entityId: taskId,
    field: "bitacora",
    newValue: content.slice(0, 140),
  });

  return entry;
}

export async function deleteComment(id: string, actorId: string | null) {
  const before = await prisma.comment.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The comment does not exist.");

  /*
    La bitácora es de sólo agregado, y eso se sostiene acá y no en la pantalla:
    una regla que dependa de que la interfaz no muestre el botón no es una regla.
    La corrección de una entrada equivocada es otra entrada que lo diga, que es
    como funciona una bitácora de verdad.
  */
  if (before.kind === "AGENT") {
    throw new ValidationError(
      "The log is not deleted: it is a record of what happened. " +
        "If something is wrong, it is corrected with a new entry."
    );
  }

  await prisma.comment.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Comment",
    entityId: id,
  });
}
