import { toDateInputValue } from "@/lib/dates";

export interface MilestoneFormValues {
  projectId: string;
  name: string;
  description: string;
  targetDate: string;
  ownerId: string;
  status: string;
}

export function emptyMilestoneFormValues(projectId = ""): MilestoneFormValues {
  return {
    projectId,
    name: "",
    description: "",
    targetDate: "",
    ownerId: "",
    status: "PENDING",
  };
}

type MilestoneRecord = {
  projectId: string;
  name: string;
  description: string | null;
  targetDate: Date | null;
  ownerId: string | null;
  status: string;
};

export function toMilestoneFormValues(m: MilestoneRecord): MilestoneFormValues {
  return {
    projectId: m.projectId,
    name: m.name,
    description: m.description ?? "",
    targetDate: toDateInputValue(m.targetDate),
    ownerId: m.ownerId ?? "",
    status: m.status,
  };
}
