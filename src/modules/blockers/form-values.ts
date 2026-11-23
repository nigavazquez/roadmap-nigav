import { toDateInputValue } from "@/lib/dates";

export interface BlockerFormValues {
  projectId: string;
  description: string;
  ownerId: string;
  detectedAt: string;
  expectedResolutionAt: string;
  impact: string;
  status: string;
}

export function emptyBlockerFormValues(projectId = ""): BlockerFormValues {
  return {
    projectId,
    description: "",
    ownerId: "",
    detectedAt: toDateInputValue(new Date()),
    expectedResolutionAt: "",
    impact: "",
    status: "OPEN",
  };
}

type BlockerRecord = {
  projectId: string | null;
  description: string;
  ownerId: string | null;
  detectedAt: Date | null;
  expectedResolutionAt: Date | null;
  impact: string | null;
  status: string;
};

export function toBlockerFormValues(b: BlockerRecord): BlockerFormValues {
  return {
    projectId: b.projectId ?? "",
    description: b.description,
    ownerId: b.ownerId ?? "",
    detectedAt: toDateInputValue(b.detectedAt),
    expectedResolutionAt: toDateInputValue(b.expectedResolutionAt),
    impact: b.impact ?? "",
    status: b.status,
  };
}
