export interface PhaseFormValues {
  name: string;
  description: string;
}

export function emptyPhaseFormValues(): PhaseFormValues {
  return { name: "", description: "" };
}

export function toPhaseFormValues(p: {
  name: string;
  description: string | null;
}): PhaseFormValues {
  return { name: p.name, description: p.description ?? "" };
}
