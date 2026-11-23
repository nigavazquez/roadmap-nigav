import "server-only";
import { prisma } from "@/lib/prisma";

export async function listProjectAttachments(projectId: string) {
  return prisma.attachment.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  });
}

export async function getAttachmentContext(id: string) {
  return prisma.attachment.findFirst({
    where: { id },
    select: { projectId: true, taskId: true },
  });
}
