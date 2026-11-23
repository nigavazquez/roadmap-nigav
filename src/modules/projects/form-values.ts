import { toDateInputValue } from "@/lib/dates";
import { commitPeriodCode, type CommitPeriodKind } from "@/lib/business";
import type { TemplateOption } from "@/modules/process-templates/queries";

export interface ProjectFormValues {
  roadmapId: string;
  /** Versión de la plantilla a instanciar. Vacío = proyecto vacío. */
  templateVersionId: string;
  /** Códigos de destino, separados por coma. */
  destinations: string;
  name: string;
  /** Prefijo del código de las tareas. Vacío = se deriva del nombre. */
  key: string;
  description: string;
  categoryId: string;
  ownerId: string;
  status: string;
  priority: string;
  /** Período de compromiso, "2026-Q4". Vacío = sin período. */
  commitPeriod: string;
  plannedStart: string;
  plannedEnd: string;
  actualStart: string;
  actualEnd: string;
  objective: string;
  problem: string;
  rationale: string;
  approach: string;
  businessImpact: string;
  kpiName: string;
  kpiTarget: string;
  successCriteria: string;
  slaCommitment: string;
  budgetPlanned: string;
  budgetActual: string;
  budgetNotApplicable: boolean;
}

export interface Option {
  value: string;
  label: string;
}

export interface ProjectFormOptions {
  roadmaps: Option[];
  users: Option[];
  categories: Option[];
  /**
   * Qué procesos se le pueden ofrecer a un proyecto de cada roadmap.
   *
   * Un roadmap que no está en el mapa es uno cuya tribu no tiene catálogo, y
   * entonces el formulario no muestra ningún selector: el alta queda
   * exactamente como antes de que las plantillas existieran.
   */
  templates?: Record<string, TemplateOption[]>;
}

export function emptyProjectFormValues(roadmapId = ""): ProjectFormValues {
  return {
    roadmapId,
    templateVersionId: "",
    destinations: "",
    name: "",
    key: "",
    description: "",
    categoryId: "",
    ownerId: "",
    status: "NOT_STARTED",
    priority: "MEDIUM",
    commitPeriod: "",
    plannedStart: "",
    plannedEnd: "",
    actualStart: "",
    actualEnd: "",
    objective: "",
    problem: "",
    rationale: "",
    approach: "",
    businessImpact: "",
    kpiName: "",
    kpiTarget: "",
    successCriteria: "",
    slaCommitment: "",
    budgetPlanned: "",
    budgetActual: "",
    budgetNotApplicable: false,
  };
}

type ProjectRecord = {
  roadmapId: string;
  name: string;
  key: string | null;
  description: string | null;
  categoryId: string | null;
  ownerId: string | null;
  status: string;
  priority: string;
  commitKind: CommitPeriodKind | null;
  commitStart: Date | null;
  plannedStart: Date | null;
  plannedEnd: Date | null;
  actualStart: Date | null;
  actualEnd: Date | null;
  objective: string | null;
  problem: string | null;
  rationale: string | null;
  approach: string | null;
  businessImpact: string | null;
  kpiName: string | null;
  kpiTarget: string | null;
  successCriteria: string | null;
  slaCommitment: string | null;
  budgetPlanned: { toString(): string } | null;
  budgetActual: { toString(): string } | null;
  budgetNotApplicable: boolean;
};

export function toProjectFormValues(p: ProjectRecord): ProjectFormValues {
  return {
    roadmapId: p.roadmapId,
    /*
      Vacíos al editar: la plantilla se elige una sola vez, al crear. Volver a
      instanciarla sobre un proyecto que ya tiene su árbol lo duplicaría.
    */
    templateVersionId: "",
    destinations: "",
    name: p.name,
    key: p.key ?? "",
    description: p.description ?? "",
    categoryId: p.categoryId ?? "",
    ownerId: p.ownerId ?? "",
    status: p.status,
    priority: p.priority,
    commitPeriod:
      p.commitKind && p.commitStart
        ? commitPeriodCode(p.commitKind, p.commitStart)
        : "",
    plannedStart: toDateInputValue(p.plannedStart),
    plannedEnd: toDateInputValue(p.plannedEnd),
    actualStart: toDateInputValue(p.actualStart),
    actualEnd: toDateInputValue(p.actualEnd),
    objective: p.objective ?? "",
    problem: p.problem ?? "",
    rationale: p.rationale ?? "",
    approach: p.approach ?? "",
    businessImpact: p.businessImpact ?? "",
    kpiName: p.kpiName ?? "",
    kpiTarget: p.kpiTarget ?? "",
    successCriteria: p.successCriteria ?? "",
    slaCommitment: p.slaCommitment ?? "",
    budgetPlanned: p.budgetPlanned != null ? p.budgetPlanned.toString() : "",
    budgetActual: p.budgetActual != null ? p.budgetActual.toString() : "",
    budgetNotApplicable: p.budgetNotApplicable,
  };
}
