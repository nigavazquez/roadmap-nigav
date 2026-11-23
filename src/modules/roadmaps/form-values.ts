import { toDateInputValue } from "@/lib/dates";

/** Valores del formulario de roadmap (todo string, apto para inputs/FormData). */
export interface RoadmapFormValues {
  name: string;
  year: string;
  quarter: string;
  periodType: string;
  squadId: string;
  status: string;
  startDate: string;
  endDate: string;
  objective: string;
  budgetPlanned: string;
  budgetActual: string;
  notes: string;
}

export function emptyRoadmapFormValues(): RoadmapFormValues {
  return {
    name: "",
    year: String(new Date().getFullYear()),
    quarter: "Q3",
    periodType: "QUARTER",
    squadId: "",
    status: "DRAFT",
    startDate: "",
    endDate: "",
    objective: "",
    budgetPlanned: "",
    budgetActual: "",
    notes: "",
  };
}

type RoadmapRecord = {
  periodType?: string;
  name: string;
  year: number;
  quarter: string;
  squadId: string | null;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  objective: string | null;
  budgetPlanned: { toString(): string } | null;
  budgetActual: { toString(): string } | null;
  notes: string | null;
};

/** Convierte un registro de roadmap (con Decimal/Date) a valores de formulario. */
export function toRoadmapFormValues(r: RoadmapRecord): RoadmapFormValues {
  return {
    name: r.name,
    year: String(r.year),
    quarter: r.quarter,
    periodType: r.periodType ?? "QUARTER",
    squadId: r.squadId ?? "",
    status: r.status,
    startDate: toDateInputValue(r.startDate),
    endDate: toDateInputValue(r.endDate),
    objective: r.objective ?? "",
    budgetPlanned: r.budgetPlanned != null ? r.budgetPlanned.toString() : "",
    budgetActual: r.budgetActual != null ? r.budgetActual.toString() : "",
    notes: r.notes ?? "",
  };
}
