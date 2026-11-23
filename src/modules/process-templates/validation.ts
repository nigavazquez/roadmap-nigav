/**
 * Validación de una plantilla de proceso.
 *
 * Corre **al guardar**, no al instanciar. Una plantilla inválida que se
 * descubre al instanciar deja el proyecto a medio crear y el error le llega a
 * quien creó el proyecto, que no escribió la plantilla y no puede arreglarla.
 * Descubrirla al guardarla la deja en manos de quien la está escribiendo.
 *
 * Devuelve una lista de problemas en vez de tirar en el primero: el editor del
 * árbol los ubica en el nodo que los provoca, y corregir de a uno sería una
 * tortura en una plantilla de 47 etapas.
 *
 * Edge-safe: función pura, sin Prisma ni `server-only`. Por eso se puede probar
 * sin base y usar desde el cliente para no ofrecer un guardado que va a fallar.
 */

import { MAX_SUBTASKS } from "@/config/tasks";
import { DESTINATION_CODES } from "@/config/destinations";
import { findGraphCycles } from "@/lib/graph";

export type TemplateNodeKind = "PHASE" | "TASK" | "SUBTASK";

export type TemplateNodeDestinationInput = {
  destination: string;
  applies: boolean;
  durationDays?: number | null;
};

export type TemplateNodeInput = {
  /**
   * Identificador **local a la plantilla**, no un id de base: las dependencias
   * se declaran entre claves y recién al guardar se resuelven contra filas. Es
   * lo que permite validar un árbol que todavía no existe.
   */
  key: string;
  kind: TemplateNodeKind;
  parentKey: string | null;
  name: string;
  description?: string | null;
  owner?: string | null;
  durationDays?: number | null;
  acceptanceCriteria?: string | null;
  perDestination?: boolean;
  destinations?: TemplateNodeDestinationInput[];
  /// Claves de los nodos que tienen que terminar antes que éste.
  dependsOn?: string[];
};

export type TemplateInput = {
  tribe: string;
  name: string;
  description?: string | null;
  nodes: TemplateNodeInput[];
};

export type TemplateIssueCode =
  | "TRIBE_VACIA"
  | "CLAVE_DUPLICADA"
  | "PADRE_INEXISTENTE"
  | "FASE_CON_PADRE"
  | "TAREA_SIN_FASE"
  | "SUBTAREA_MAL_COLGADA"
  | "DEMASIADAS_HERMANAS"
  | "RAMA_CON_SUBTAREAS"
  | "DESTINO_DESCONOCIDO"
  | "DESTINO_DUPLICADO"
  | "DEPENDENCIA_INEXISTENTE"
  | "DEPENDENCIA_DE_SI_MISMA"
  | "CICLO";

export type TemplateIssue = {
  code: TemplateIssueCode;
  message: string;
  /// Dónde ubicarlo en el editor. Ausente cuando el problema es de la plantilla
  /// entera y no de un nodo.
  nodeKey?: string;
  /// Sólo en `CICLO`: las claves que lo forman, en orden y cerrando el lazo.
  cycle?: string[];
};

export function validateTemplate(input: TemplateInput): TemplateIssue[] {
  const issues: TemplateIssue[] = [];
  const nodes = input.nodes ?? [];

  /*
    Acá sólo se exige que haya tribu. **Cuál** es válida no se puede decidir sin
    base: `Squad.tribes` admite texto libre, así que una tribu fuera del catálogo
    curado puede ser perfectamente real si algún squad la declara. Validarla
    contra la lista de `src/config/squads.ts` dejaría a esos squads sin poder
    tener plantilla nunca. La comprobación vive en el servicio, que puede mirar
    las dos fuentes.
  */
  if (!input.tribe?.trim()) {
    issues.push({
      code: "TRIBE_VACIA",
      message: "The template must declare which tribe it belongs to.",
    });
  }

  // Índice por clave. Las duplicadas se reportan y se ignoran de ahí en más:
  // seguir con un índice ambiguo produciría errores en cascada que no ayudan.
  const byKey = new Map<string, TemplateNodeInput>();
  for (const node of nodes) {
    if (byKey.has(node.key)) {
      issues.push({
        code: "CLAVE_DUPLICADA",
        nodeKey: node.key,
        message: `More than one node uses the key "${node.key}".`,
      });
      continue;
    }
    byKey.set(node.key, node);
  }

  const childCount = new Map<string, number>();

  for (const node of byKey.values()) {
    const parent = node.parentKey ? byKey.get(node.parentKey) : null;

    if (node.parentKey && !parent) {
      issues.push({
        code: "PADRE_INEXISTENTE",
        nodeKey: node.key,
        message: `"${node.name}" hangs from "${node.parentKey}", which does not exist in the template.`,
      });
    }

    if (parent) {
      childCount.set(node.parentKey!, (childCount.get(node.parentKey!) ?? 0) + 1);
    }

    switch (node.kind) {
      case "PHASE":
        if (node.parentKey) {
          issues.push({
            code: "FASE_CON_PADRE",
            nodeKey: node.key,
            message: `Phase "${node.name}" cannot hang from another node: phases are the top level.`,
          });
        }
        break;

      case "TASK":
        if (!parent || parent.kind !== "PHASE") {
          issues.push({
            code: "TAREA_SIN_FASE",
            nodeKey: node.key,
            message: `"${node.name}" must hang from a phase. Every top-level task lives inside one.`,
          });
        }
        break;

      case "SUBTASK":
        if (!parent || parent.kind !== "TASK") {
          issues.push({
            code: "SUBTAREA_MAL_COLGADA",
            nodeKey: node.key,
            message: `"${node.name}" is a subtask and can only hang from a task: the tree allows a single subtask level.`,
          });
        }
        break;
    }

    if (node.perDestination) {
      const declared = node.destinations ?? [];
      const seen = new Set<string>();
      for (const d of declared) {
        if (!DESTINATION_CODES.includes(d.destination)) {
          issues.push({
            code: "DESTINO_DESCONOCIDO",
            nodeKey: node.key,
            message: `"${node.name}" declares destination "${d.destination}", which is not in the catalogue.`,
          });
        }
        if (seen.has(d.destination)) {
          issues.push({
            code: "DESTINO_DUPLICADO",
            nodeKey: node.key,
            message: `"${node.name}" declares destination "${d.destination}" twice.`,
          });
        }
        seen.add(d.destination);
      }
    }

    for (const dep of node.dependsOn ?? []) {
      if (dep === node.key) {
        issues.push({
          code: "DEPENDENCIA_DE_SI_MISMA",
          nodeKey: node.key,
          message: `"${node.name}" depends on itself.`,
        });
        continue;
      }
      if (!byKey.has(dep)) {
        issues.push({
          code: "DEPENDENCIA_INEXISTENTE",
          nodeKey: node.key,
          message: `"${node.name}" depends on "${dep}", which does not exist in the template.`,
        });
      }
    }
  }

  // Tope de hermanas y ramas indivisibles.
  for (const node of byKey.values()) {
    const children = childCount.get(node.key) ?? 0;

    if (node.kind === "TASK" && children > MAX_SUBTASKS) {
      issues.push({
        code: "DEMASIADAS_HERMANAS",
        nodeKey: node.key,
        message: `"${node.name}" declares ${children} subtasks and the maximum is ${MAX_SUBTASKS}.`,
      });
    }

    // La rama por destino ocupa el único nivel de subtarea disponible: si la
    // etapa además declara subtareas propias, al instanciar no habría dónde
    // poner las ramas.
    if (node.perDestination && children > 0) {
      issues.push({
        code: "RAMA_CON_SUBTAREAS",
        nodeKey: node.key,
        message: `"${node.name}" branches by destination and also declares subtasks. The destination branch takes the only subtask level, so the two cannot coexist.`,
      });
    }
  }

  issues.push(...findCycles(byKey));

  return issues;
}

/**
 * Ciclos en el grafo de dependencias.
 *
 * No es un caso hipotético: el proceso NPI tal como está escrito tiene uno
 * —los artworks finales necesitan el render, el render necesita la muestra de
 * preproducción, y la muestra necesita los artworks finales aprobados—. El
 * cronograma de la planilla lo resuelve en silencio arrancando los renders
 * sobre la primera muestra en vez de la aprobada, y nadie lo escribió nunca.
 *
 * Reporta el lazo con sus claves en orden para que se pueda ver dónde cortarlo,
 * que es lo único accionable; decir "hay un ciclo" y nada más obliga a
 * buscarlo a mano entre 47 etapas.
 *
 * El recorrido en sí vive en `src/lib/graph.ts`, porque el mismo grafo aparece
 * entre los pedidos de una ronda de demanda. Acá queda lo propio de una
 * plantilla: traducir el lazo a un problema con el nombre de cada etapa.
 */
function findCycles(byKey: Map<string, TemplateNodeInput>): TemplateIssue[] {
  const graph = new Map(
    [...byKey].map(([key, node]) => [key, node.dependsOn ?? []] as const)
  );

  return findGraphCycles(graph).map((cycle) => {
    const names = cycle.map((k) => byKey.get(k)?.name ?? k);
    return {
      code: "CICLO",
      nodeKey: cycle[0],
      cycle,
      message: `The dependencies bite their own tail: ${names.join(" → ")} → ${names[0]}. One of those precedences is not real and has to be cut.`,
    };
  });
}
