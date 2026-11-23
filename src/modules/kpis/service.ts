import "server-only";
import type { Semaphore } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import type { KpiFormInput } from "./schema";

const AUDIT_FIELDS = ["name", "currentValue", "targetValue", "semaphore"] as const;

function toData(input: KpiFormInput) {
  return {
    projectId: input.projectId,
    name: input.name,
    currentValue: input.currentValue ?? null,
    targetValue: input.targetValue ?? null,
    unit: input.unit ?? null,
    frequency: input.frequency ?? null,
    ownerId: input.ownerId ?? null,
    semaphore: input.semaphore as Semaphore,
  };
}

export async function createKpi(input: KpiFormInput, actorId: string | null) {
  const kpi = await prisma.kpi.create({ data: toData(input) });
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Kpi",
    entityId: kpi.id,
    newValue: kpi.name,
  });
  return kpi;
}

export async function updateKpi(
  id: string,
  input: KpiFormInput,
  actorId: string | null
) {
  const before = await prisma.kpi.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The indicator does not exist.");
  const after = await prisma.kpi.update({ where: { id }, data: toData(input) });
  await logChanges({
    actorId,
    entityType: "Kpi",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteKpi(id: string, actorId: string | null) {
  const before = await prisma.kpi.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The indicator does not exist.");
  await prisma.kpi.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Kpi",
    entityId: id,
    oldValue: before.name,
  });
}
