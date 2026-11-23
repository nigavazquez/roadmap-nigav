export interface KpiFormValues {
  projectId: string;
  name: string;
  currentValue: string;
  targetValue: string;
  unit: string;
  frequency: string;
  ownerId: string;
  semaphore: string;
}

export function emptyKpiFormValues(projectId = ""): KpiFormValues {
  return {
    projectId,
    name: "",
    currentValue: "",
    targetValue: "",
    unit: "",
    frequency: "",
    ownerId: "",
    semaphore: "GREEN",
  };
}

type KpiRecord = {
  projectId: string;
  name: string;
  currentValue: { toString(): string } | null;
  targetValue: { toString(): string } | null;
  unit: string | null;
  frequency: string | null;
  ownerId: string | null;
  semaphore: string;
};

export function toKpiFormValues(k: KpiRecord): KpiFormValues {
  return {
    projectId: k.projectId,
    name: k.name,
    currentValue: k.currentValue != null ? k.currentValue.toString() : "",
    targetValue: k.targetValue != null ? k.targetValue.toString() : "",
    unit: k.unit ?? "",
    frequency: k.frequency ?? "",
    ownerId: k.ownerId ?? "",
    semaphore: k.semaphore,
  };
}
