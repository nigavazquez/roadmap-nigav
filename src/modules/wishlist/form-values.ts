/**
 * Los valores tal como los maneja el formulario: todo cadena, porque eso es lo
 * que devuelve un `input`. La conversión a tipos del dominio la hace el esquema
 * del lado del servidor, no el componente.
 */
import type { WishlistRow } from "./queries";

export interface Option {
  value: string;
  label: string;
}

export interface CaptureFormValues {
  title: string;
  problem: string;
  tribe: string;
  requesterArea: string;
  requestedById: string;
  outcome: string;
  okrRef: string;
  kpiNote: string;
  impact: string;
  urgency: string;
  tshirt: string;
}

export function emptyCaptureValues(
  currentUserId: string,
  tribe = ""
): CaptureFormValues {
  return {
    title: "",
    problem: "",
    tribe,
    requesterArea: "",
    // El solicitante arranca en quien tiene la sesión, y se puede cambiar: a
    // veces uno carga el pedido de otro, y que figure el que tipeó rompe el
    // rastro de quién lo necesita.
    requestedById: currentUserId,
    outcome: "",
    okrRef: "",
    kpiNote: "",
    impact: "",
    urgency: "",
    tshirt: "",
  };
}

export interface TriageFormValues {
  title: string;
  problem: string;
  requesterArea: string;
  tribe: string;
  ownerId: string;
  impact: string;
  urgency: string;
  tshirt: string;
  outcome: string;
  okrRef: string;
  kpiNote: string;
  dependsOnTribes: string[];
  dependencyNotes: string;
  techRef: string;
}

export function toTriageValues(item: WishlistRow): TriageFormValues {
  return {
    title: item.title,
    problem: item.problem,
    requesterArea: item.requesterArea,
    tribe: item.tribe,
    ownerId: item.ownerId ?? "",
    impact: item.impact ?? "",
    urgency: item.urgency ?? "",
    tshirt: item.tshirt ?? "",
    outcome: item.outcome ?? "",
    okrRef: item.okrRef ?? "",
    kpiNote: item.kpiNote ?? "",
    dependsOnTribes: item.dependsOnTribes,
    dependencyNotes: item.dependencyNotes ?? "",
    techRef: item.techRef ?? "",
  };
}

/** Cómo se nombra un pedido en un selector: el código primero, que es lo que la gente dice. */
export function itemLabel(item: { code: string; title: string }): string {
  return `${item.code} · ${item.title}`;
}
