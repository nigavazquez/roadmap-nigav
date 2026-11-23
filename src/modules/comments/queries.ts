import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const authorSelect = {
  author: { select: { id: true, name: true, email: true, image: true } },
} satisfies Prisma.CommentInclude;

export type CommentWithAuthor = Prisma.CommentGetPayload<{
  include: typeof authorSelect;
}>;

export type CommentNode = CommentWithAuthor & { replies: CommentWithAuthor[] };

/**
 * Conversación de un proyecto o de una tarea, en forma de hilo (respuestas
 * anidadas un nivel).
 *
 * Deja afuera la bitácora: son dos solapas distintas porque responden preguntas
 * distintas —"¿qué dijimos?" contra "¿qué hizo el agente?"—, y mezclarlas
 * borraría la razón de tenerlas separadas.
 */
export async function listComments(
  target: { projectId: string } | { taskId: string }
): Promise<CommentNode[]> {
  const comments = await prisma.comment.findMany({
    where: { ...target, kind: "HUMAN" },
    orderBy: { createdAt: "asc" },
    include: authorSelect,
  });

  const roots: CommentNode[] = [];
  const byId = new Map<string, CommentNode>();
  for (const c of comments) {
    if (!c.parentId) {
      const node = { ...c, replies: [] as CommentWithAuthor[] };
      byId.set(c.id, node);
      roots.push(node);
    }
  }
  for (const c of comments) {
    if (c.parentId && byId.has(c.parentId)) {
      byId.get(c.parentId)!.replies.push(c);
    }
  }
  return roots;
}

/**
 * Bitácora de una tarea: cronológica y sin anidar, porque no se responde.
 *
 * Con tope y no con paginado: hoy una tarea no tiene ninguna entrada —los datos
 * vinieron por import y no por la app—, y un listado que crece con el uso se
 * resuelve mejor cortando que agregando controles que nadie va a usar todavía.
 */
export async function listAgentLog(taskId: string, take = 200) {
  return prisma.comment.findMany({
    where: { taskId, kind: "AGENT" },
    orderBy: { createdAt: "desc" },
    include: authorSelect,
    take,
  });
}

export async function getCommentContext(id: string) {
  return prisma.comment.findFirst({
    where: { id },
    select: { authorId: true, projectId: true, taskId: true, kind: true },
  });
}
