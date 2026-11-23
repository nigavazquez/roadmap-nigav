import { toDateInputValue } from "@/lib/dates";

export interface RiskFormValues {
  projectId: string;
  title: string;
  description: string;
  ownerId: string;
  probability: string;
  impact: string;
  mitigation: string;
  targetDate: string;
  status: string;
}

export function emptyRiskFormValues(projectId = ""): RiskFormValues {
  return {
    projectId,
    title: "",
    description: "",
    ownerId: "",
    probability: "MEDIUM",
    impact: "MEDIUM",
    mitigation: "",
    targetDate: "",
    status: "OPEN",
  };
}

type RiskRecord = {
  projectId: string;
  title: string;
  description: string | null;
  ownerId: string | null;
  probability: string;
  impact: string;
  mitigation: string | null;
  targetDate: Date | null;
  status: string;
};

export function toRiskFormValues(r: RiskRecord): RiskFormValues {
  return {
    projectId: r.projectId,
    title: r.title,
    description: r.description ?? "",
    ownerId: r.ownerId ?? "",
    probability: r.probability,
    impact: r.impact,
    mitigation: r.mitigation ?? "",
    targetDate: toDateInputValue(r.targetDate),
    status: r.status,
  };
}
