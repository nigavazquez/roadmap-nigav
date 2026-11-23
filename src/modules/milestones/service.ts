import "server-only";
import type { MilestoneStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import { fromDateInput } from "@/lib/dates";
import type { MilestoneFormInput } from "./schema";

const AUDIT_FIELDS = ["name", "status", "targetDate", "ownerId"] as const;

function toData(input: MilestoneFormInput) {
  return {
    projectId: input.projectId,
    name: input.name,
    description: input.description ?? null,
    targetDate: fromDateInput(input.targetDate),
    ownerId: input.ownerId ?? null,
    status: input.status as MilestoneStatus,
  };
}

export async function createMilestone(
  input: MilestoneFormInput,
  actorId: string | null
) {
  const m = await prisma.milestone.create({ data: toData(input) });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Milestone",
    entityId: m.id,
    newValue: m.name,
  });
  return m;
}

export async function updateMilestone(
  id: string,
  input: MilestoneFormInput,
  actorId: string | null
) {
  const before = await prisma.milestone.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The milestone does not exist.");
  const after = await prisma.milestone.update({
    where: { id },
    data: toData(input),
  });
  await logChanges({
    actorId,
    entityType: "Milestone",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteMilestone(id: string, actorId: string | null) {
  const before = await prisma.milestone.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The milestone does not exist.");
  await prisma.milestone.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Milestone",
    entityId: id,
    oldValue: before.name,
  });
}

// --- Entregables ----------------------------------------------------------

export async function addDeliverable(
  milestoneId: string,
  name: string,
  evidenceUrl: string | null
) {
  await prisma.deliverable.create({
    data: { milestoneId, name, evidenceUrl },
  });
}

export async function toggleDeliverable(id: string, isDone: boolean) {
  await prisma.deliverable.update({ where: { id }, data: { isDone } });
}

export async function removeDeliverable(id: string) {
  await prisma.deliverable.delete({ where: { id } });
}
