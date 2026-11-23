import "server-only";
import type { BlockerStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import { fromDateInput } from "@/lib/dates";
import { notifyProjectLeads } from "@/modules/notifications/service";
import type { BlockerFormInput } from "./schema";

const AUDIT_FIELDS = ["status", "ownerId", "expectedResolutionAt"] as const;

function toData(input: BlockerFormInput, prevResolvedAt?: Date | null) {
  const status = input.status as BlockerStatus;
  const resolving = status === "RESOLVED";
  return {
    projectId: input.projectId,
    description: input.description,
    ownerId: input.ownerId ?? null,
    detectedAt: fromDateInput(input.detectedAt) ?? new Date(),
    expectedResolutionAt: fromDateInput(input.expectedResolutionAt),
    resolvedAt: resolving ? (prevResolvedAt ?? new Date()) : null,
    impact: input.impact ?? null,
    status,
  };
}

export async function createBlocker(
  input: BlockerFormInput,
  actorId: string | null
) {
  const blocker = await prisma.blocker.create({ data: toData(input) });
  await notifyProjectLeads(
    input.projectId,
    {
      type: "BLOCKER_CREATED",
      title: "New blocker recorded",
      body: blocker.description.slice(0, 140),
      entityType: "Project",
      entityId: input.projectId,
    },
    actorId
  );
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Blocker",
    entityId: blocker.id,
    newValue: blocker.description.slice(0, 120),
  });
  return blocker;
}

export async function updateBlocker(
  id: string,
  input: BlockerFormInput,
  actorId: string | null
) {
  const before = await prisma.blocker.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The blocker does not exist.");
  const after = await prisma.blocker.update({
    where: { id },
    data: toData(input, before.resolvedAt),
  });
  await logChanges({
    actorId,
    entityType: "Blocker",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteBlocker(id: string, actorId: string | null) {
  const before = await prisma.blocker.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The blocker does not exist.");
  await prisma.blocker.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Blocker",
    entityId: id,
    oldValue: before.description.slice(0, 120),
  });
}
