import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import type { AttachmentFormInput } from "./schema";

export async function addProjectAttachment(
  projectId: string,
  input: AttachmentFormInput,
  uploadedById: string | null
) {
  const attachment = await prisma.attachment.create({
    data: {
      projectId,
      url: input.url,
      fileName: input.fileName ?? null,
      isLink: true,
      uploadedById,
    },
  });
  await logActivity({
    actorId: uploadedById,
    action: "UPDATE",
    entityType: "Project",
    entityId: projectId,
    field: "attachment",
    newValue: input.fileName ?? input.url,
  });
  return attachment;
}

export async function deleteAttachment(id: string, actorId: string | null) {
  const before = await prisma.attachment.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The attachment does not exist.");
  await prisma.attachment.delete({ where: { id } });
  if (before.projectId) {
    await logActivity({
      actorId,
      action: "UPDATE",
      entityType: "Project",
      entityId: before.projectId,
      field: "attachment",
      oldValue: before.fileName ?? before.url,
    });
  }
}
