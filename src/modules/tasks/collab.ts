import "server-only";
import { prisma } from "@/lib/prisma";
import { describeActivity } from "@/lib/activity-format";
import { listAgentLog, listComments } from "@/modules/comments/queries";
import type { TaskDetail } from "./detail";

/** Tope de lo que entra en una solapa. Ver `listAgentLog` sobre por qué no pagina. */
const LIMIT = 200;

const authorOf = (a: { id: string; name: string | null; email: string }) => ({
  id: a.id,
  name: a.name,
  email: a.email,
});

/**
 * Todo lo que llena las solapas de una tarea, en paralelo.
 *
 * Las cinco consultas van juntas porque los contadores de las pestañas se ven
 * apenas se abre el panel: traerlas al hacer clic dejaría los números en blanco
 * justo cuando sirven para decidir a qué solapa ir. Todas pegan por índice.
 */
export async function getTaskCollab(
  taskId: string
): Promise<TaskDetail["collab"]> {
  const [comments, agentLog, activity, links, subtasks] = await Promise.all([
    listComments({ taskId }),
    listAgentLog(taskId, LIMIT),
    prisma.activityLog.findMany({
      where: { entityType: "Task", entityId: taskId },
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { name: true, email: true } } },
      take: LIMIT,
    }),
    prisma.attachment.findMany({
      where: { taskId },
      orderBy: { createdAt: "desc" },
      select: { id: true, url: true, fileName: true, createdAt: true },
    }),
    prisma.task.findMany({
      where: { parentId: taskId },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, status: true },
    }),
  ]);

  return {
    comments: comments.map((c) => ({
      id: c.id,
      content: c.content,
      createdAt: c.createdAt.toISOString(),
      author: authorOf(c.author),
      replies: c.replies.map((r) => ({
        id: r.id,
        content: r.content,
        createdAt: r.createdAt.toISOString(),
        author: authorOf(r.author),
      })),
    })),
    agentLog: agentLog.map((e) => ({
      id: e.id,
      content: e.content,
      createdAt: e.createdAt.toISOString(),
      author: authorOf(e.author),
    })),
    activity: activity.map((a) => ({
      id: a.id,
      createdAt: a.createdAt.toISOString(),
      // Se redacta acá y no en la pantalla: el mismo texto que muestra el
      // historial global, para que la tarea no cuente las cosas de otra manera.
      text: describeActivity(a),
      actorName: a.actor?.name ?? a.actor?.email ?? null,
    })),
    links: links.map((l) => ({
      id: l.id,
      url: l.url,
      fileName: l.fileName,
      createdAt: l.createdAt.toISOString(),
    })),
    subtasks,
  };
}
