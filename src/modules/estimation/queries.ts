import "server-only";
import { prisma } from "@/lib/prisma";
import type { WorkKindName } from "@/config/enums";

export interface FactorRow {
  id: string;
  workKind: WorkKindName;
  factor: number;
  notes: string | null;
}

/** Factores de productividad, ordenados por impacto (menor factor primero). */
export async function listEstimationFactors(): Promise<FactorRow[]> {
  const rows = await prisma.estimationFactor.findMany({ orderBy: { factor: "asc" } });
  return rows.map((r) => ({
    id: r.id,
    workKind: r.workKind as WorkKindName,
    factor: Number(r.factor),
    notes: r.notes,
  }));
}

/** Mapa listo para aplicar a una tarea: `factorByKind[task.workKind]`. */
export async function getFactorMap(): Promise<Partial<Record<WorkKindName, number>>> {
  const rows = await listEstimationFactors();
  return Object.fromEntries(rows.map((r) => [r.workKind, r.factor]));
}
