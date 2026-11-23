import { toDateInputValue } from "@/lib/dates";

export interface AdHocFormValues {
  title: string;
  description: string;
  requestedBy: string;
  projectId: string;
  ownerId: string;
  priority: string;
  status: string;
  impact: string;
  estimatedHours: string;
  requestedAt: string;
  dueDate: string;
}

export function emptyAdHocFormValues(): AdHocFormValues {
  return {
    title: "",
    description: "",
    requestedBy: "",
    projectId: "",
    ownerId: "",
    priority: "HIGH",
    status: "PENDING",
    impact: "",
    estimatedHours: "",
    requestedAt: toDateInputValue(new Date()),
    dueDate: "",
  };
}

type AdHocRecord = {
  title: string;
  description: string | null;
  requestedBy: string | null;
  projectId: string | null;
  ownerId: string | null;
  priority: string;
  status: string;
  impact: string | null;
  estimatedHours: { toString(): string } | null;
  requestedAt: Date | null;
  dueDate: Date | null;
};

export function toAdHocFormValues(r: AdHocRecord): AdHocFormValues {
  return {
    title: r.title,
    description: r.description ?? "",
    requestedBy: r.requestedBy ?? "",
    projectId: r.projectId ?? "",
    ownerId: r.ownerId ?? "",
    priority: r.priority,
    status: r.status,
    impact: r.impact ?? "",
    estimatedHours: r.estimatedHours != null ? r.estimatedHours.toString() : "",
    requestedAt: toDateInputValue(r.requestedAt),
    dueDate: toDateInputValue(r.dueDate),
  };
}
