/**
 * Resumen de las tools, para documentarlas dentro de la app.
 *
 * Se deriva de `TOOLS` en vez de mantener una lista aparte: una tabla escrita a
 * mano en la pantalla de administración queda vieja en el primer cambio, y
 * nadie se entera hasta que alguien la sigue y no funciona.
 */
import type { McpToolDef } from "./tools";

export interface ToolSummary {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  /** Parámetros de entrada, en el orden en que están declarados. */
  inputs: string[];
}

export function summarizeTools(tools: readonly McpToolDef[]): ToolSummary[] {
  return tools.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    readOnly: t.readOnly,
    inputs: Object.keys(t.input),
  }));
}

/**
 * Las de lectura primero y después las de escritura, y dentro de cada grupo en
 * el orden del código —que agrupa por tema— en vez de alfabético.
 */
export function groupTools(summaries: ToolSummary[]) {
  return {
    readOnly: summaries.filter((t) => t.readOnly),
    write: summaries.filter((t) => !t.readOnly),
  };
}
