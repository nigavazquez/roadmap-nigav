import type { MiniTone } from "@/modules/flow/map";

/**
 * Colores de estado de Flow, compartidos por la miniatura y el grafo de
 * detalle: un nodo verde tiene que querer decir lo mismo en los dos.
 * Los valores viven en `globals.css` (`--flow-*`), con su versión oscura.
 */
export const FLOW_COLOR: Record<MiniTone, string> = {
  done: "var(--flow-done)",
  working: "var(--flow-working)",
  late: "var(--flow-late)",
  blocked: "var(--flow-blocked)",
  pending: "var(--flow-pending)",
};

export const FLOW_LABEL: Record<MiniTone, string> = {
  done: "Done",
  working: "In progress",
  late: "Late",
  blocked: "Blocked",
  pending: "Not started",
};

/** De abajo hacia arriba en una barra: lo hecho es la base. */
export const FLOW_ORDER: MiniTone[] = ["done", "working", "late", "blocked", "pending"];
