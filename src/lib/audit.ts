import "server-only";
import type { ActivityAction, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Registra una entrada de auditoría (inmutable). */
export async function logActivity(input: {
  actorId?: string | null;
  action: ActivityAction;
  entityType: string;
  entityId: string;
  field?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  /**
   * Día en que el hecho ocurrió, cuando quien lo registra lo declara. Se guarda
   * aparte de `createdAt` a propósito: con los dos, una carga tardía se lee como
   * tal en vez de parecer que alguien cambió de opinión hoy.
   */
  occurredOn?: Date | null;
}): Promise<void> {
  await prisma.activityLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      field: input.field ?? null,
      oldValue: input.oldValue ?? null,
      newValue: input.newValue ?? null,
      occurredOn: input.occurredOn ?? null,
    },
  });
}

function stringifyValue(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "toString" in value) return String(value);
  return String(value);
}

const STATUS_FIELDS = new Set(["status"]);
const OWNER_FIELDS = new Set(["ownerId"]);
const DATE_FIELDS = new Set([
  "startDate",
  "endDate",
  "plannedStart",
  "plannedEnd",
  "actualStart",
  "actualEnd",
  "dueDate",
  "targetDate",
]);

function actionForField(field: string): ActivityAction {
  if (STATUS_FIELDS.has(field)) return "STATUS_CHANGE";
  if (OWNER_FIELDS.has(field)) return "OWNER_CHANGE";
  if (DATE_FIELDS.has(field)) return "DATE_CHANGE";
  return "UPDATE";
}

/**
 * Compara `before`/`after` en los campos indicados y registra una entrada de
 * auditoría por cada cambio detectado.
 */
export async function logChanges<T extends Record<string, unknown>>(input: {
  actorId?: string | null;
  entityType: string;
  entityId: string;
  before: T;
  after: T;
  fields: (keyof T & string)[];
}): Promise<void> {
  const entries: Prisma.ActivityLogCreateManyInput[] = [];

  for (const field of input.fields) {
    const oldValue = stringifyValue(input.before[field]);
    const newValue = stringifyValue(input.after[field]);
    if (oldValue === newValue) continue;
    entries.push({
      actorId: input.actorId ?? null,
      action: actionForField(field),
      entityType: input.entityType,
      entityId: input.entityId,
      field,
      oldValue,
      newValue,
    });
  }

  if (entries.length > 0) {
    await prisma.activityLog.createMany({ data: entries });
  }
}
