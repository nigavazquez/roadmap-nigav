import "server-only";
import type { RiskFactor, RiskLevel, RiskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import { fromDateInput } from "@/lib/dates";
import { computeRiskLevel } from "@/lib/business";
import { notifyProjectLeads } from "@/modules/notifications/service";
import type { RiskFactorName } from "@/config/enums";
import type { RiskFormInput } from "./schema";

const AUDIT_FIELDS = [
  "title",
  "probability",
  "impact",
  "level",
  "status",
  "ownerId",
  "targetDate",
] as const;

function toData(input: RiskFormInput) {
  const level = computeRiskLevel(
    input.probability as RiskFactorName,
    input.impact as RiskFactorName
  );
  return {
    projectId: input.projectId,
    title: input.title,
    description: input.description ?? null,
    ownerId: input.ownerId ?? null,
    probability: input.probability as RiskFactor,
    impact: input.impact as RiskFactor,
    level: level as RiskLevel,
    mitigation: input.mitigation ?? null,
    targetDate: fromDateInput(input.targetDate),
    status: input.status as RiskStatus,
  };
}

async function notifyIfCritical(
  level: string,
  input: RiskFormInput,
  title: string,
  actorId: string | null
) {
  if (level === "CRITICAL") {
    await notifyProjectLeads(
      input.projectId,
      {
        type: "RISK_CRITICAL",
        title,
        body: input.title,
        entityType: "Project",
        entityId: input.projectId,
      },
      actorId
    );
  }
}

export async function createRisk(input: RiskFormInput, actorId: string | null) {
  const risk = await prisma.risk.create({ data: toData(input) });
  await notifyIfCritical(risk.level, input, "Critical risk recorded", actorId);
  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "Risk",
    entityId: risk.id,
    newValue: risk.title,
  });
  return risk;
}

export async function updateRisk(
  id: string,
  input: RiskFormInput,
  actorId: string | null
) {
  const before = await prisma.risk.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The risk does not exist.");
  const after = await prisma.risk.update({ where: { id }, data: toData(input) });
  if (before.level !== "CRITICAL") {
    await notifyIfCritical(after.level, input, "A risk turned critical", actorId);
  }
  await logChanges({
    actorId,
    entityType: "Risk",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

export async function deleteRisk(id: string, actorId: string | null) {
  const before = await prisma.risk.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The risk does not exist.");
  await prisma.risk.delete({ where: { id } });
  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "Risk",
    entityId: id,
    oldValue: before.title,
  });
}
