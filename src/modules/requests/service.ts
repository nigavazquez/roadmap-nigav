import "server-only";
import type { AdHocStatus, Priority } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import { fromDateInput } from "@/lib/dates";
import type { AdHocFormInput } from "./schema";

const AUDIT_FIELDS = ["status", "priority", "projectId", "ownerId", "dueDate"] as const;

function toData(input: AdHocFormInput, prevResolvedAt?: Date | null) {
  const status = input.status as AdHocStatus;
  const closing = status === "DONE" || status === "CANCELLED";
  return {
    title: input.title,
    description: input.description ?? null,
    requestedBy: input.requestedBy ?? null,
    projectId: input.projectId ?? null,
    ownerId: input.ownerId ?? null,
    priority: input.priority as Priority,
    status,
    impact: input.impact ?? null,
    estimatedHours: input.estimatedHours ?? null,
    requestedAt: fromDateInput(input.requestedAt) ?? new Date(),
    dueDate: fromDateInput(input.dueDate),
    resolvedAt: closing ? (prevResolvedAt ?? new Date()) : null,
  };
}

export async function createAdHocRequest(input: AdHocFormInput, actorId: string | null) {
  const req = await prisma.adHocRequest.create({ data: toData(input) });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "AdHocRequest",
    entityId: req.id,
    newValue: req.title.slice(0, 120),
  });
  return req;
}

export async function updateAdHocRequest(
  id: string,
  input: AdHocFormInput,
  actorId: string | null
) {
  const before = await prisma.adHocRequest.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The request does not exist.");
  const after = await prisma.adHocRequest.update({
    where: { id },
    data: toData(input, before.resolvedAt),
  });
  await logChanges({
    actorId,
    entityType: "AdHocRequest",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteAdHocRequest(id: string, actorId: string | null) {
  const before = await prisma.adHocRequest.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The request does not exist.");
  await prisma.adHocRequest.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "AdHocRequest",
    entityId: id,
    oldValue: before.title.slice(0, 120),
  });
}
