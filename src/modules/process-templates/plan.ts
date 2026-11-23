/**
 * De la plantilla al árbol concreto de un proyecto: qué tareas nacen, cómo se
 * ramifican por destino y en qué fecha cae cada una.
 *
 * Es una función pura a propósito. El cálculo hacia adelante es lo único que la
 * planilla que vinimos a reemplazar hace bien, y es donde más fácil se cuela un
 * error de un día; poder probarlo sin base es lo que permite ponerle los casos
 * reales —MINI HPW y BPM a tres destinos— como prueba de aceptación.
 *
 * Edge-safe: sin Prisma ni `server-only`.
 */

import type { TemplateNodeInput } from "./validation";

/** Una unidad de trabajo ya resuelta, lista para convertirse en fila. */
export type PlannedItem = {
  /// Identificador sintético dentro del plan. Para un nodo sin ramificar es la
  /// clave del nodo; para una rama, `clave@DESTINO`.
  id: string;
  sourceKey: string;
  kind: "PHASE" | "TASK" | "SUBTASK";
  parentId: string | null;
  name: string;
  description: string | null;
  owner: string | null;
  acceptanceCriteria: string | null;
  /// Sólo en las ramas. Es lo que distingue "Certificate · MEX" de su hermana.
  destination: string | null;
  durationDays: number | null;
  dependsOn: string[];
  /**
   * Un contenedor no es trabajo: es la etapa ramificada, cuyas fechas salen de
   * sus ramas. Existe para que una tarea común pueda depender de "la
   * certificación" sin tener que nombrar cada país.
   */
  isContainer: boolean;
};

export type ExpandInput = {
  nodes: TemplateNodeInput[];
  /// Destinos del proyecto. Vacío significa que no se ramifica nada.
  destinations: string[];
};

/**
 * Qué duración le toca a un nodo en un destino.
 *
 * Un destino que la plantilla no declara **aplica**, con la duración general
 * del nodo. La exclusión se escribe: el ensayo CB declara que no aplica a
 * México, en vez de que México tenga que estar ausente de la lista. Es la misma
 * información, pero dicha de una forma que se puede revisar —una fila que dice
 * "no aplica" se ve; una fila ausente hay que notarla—.
 */
function durationFor(
  node: TemplateNodeInput,
  destination: string
): { applies: boolean; durationDays: number | null } {
  const declared = (node.destinations ?? []).find(
    (d) => d.destination === destination
  );
  if (!declared) return { applies: true, durationDays: node.durationDays ?? null };
  return {
    applies: declared.applies,
    durationDays: declared.durationDays ?? node.durationDays ?? null,
  };
}

/**
 * Expande la plantilla contra los destinos del proyecto.
 *
 * Una etapa marcada por destino produce una rama por cada destino donde
 * aplique. Si no aplica a ninguno, la etapa entera no se crea: es el `N / A` de
 * la planilla, pero por ausencia en vez de por una celda escrita a mano.
 */
export function expandTemplate(input: ExpandInput): PlannedItem[] {
  const { nodes } = input;
  const destinations = input.destinations ?? [];
  const byKey = new Map(nodes.map((n) => [n.key, n]));

  /** Claves que no producen ninguna fila, por no aplicar a ningún destino. */
  const omitted = new Set<string>();
  /** Claves que se ramificaron, con los destinos que efectivamente salieron. */
  const branched = new Map<string, string[]>();

  for (const node of nodes) {
    if (!node.perDestination || destinations.length === 0) continue;
    const applicable = destinations.filter(
      (d) => durationFor(node, d).applies
    );
    if (applicable.length === 0) omitted.add(node.key);
    else branched.set(node.key, applicable);
  }

  // Una fase o tarea cuyo padre se omitió tampoco nace.
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (omitted.has(node.key)) continue;
      if (node.parentKey && omitted.has(node.parentKey)) {
        omitted.add(node.key);
        changed = true;
      }
    }
  }

  const items: PlannedItem[] = [];

  const resolveDeps = (node: TemplateNodeInput, destination: string | null) =>
    (node.dependsOn ?? [])
      .filter((dep) => !omitted.has(dep) && byKey.has(dep))
      .map((dep) => {
        const depBranches = branched.get(dep);
        if (!depBranches) return dep;
        // Rama contra rama del mismo destino: el despacho a México espera la
        // certificación de México, no la de Argentina.
        if (destination && depBranches.includes(destination)) {
          return `${dep}@${destination}`;
        }
        // El otro extremo no se ramifica —o se ramifica a otros destinos—, así
        // que espera al contenedor, o sea a que terminen todas las ramas.
        return dep;
      });

  for (const node of nodes) {
    if (omitted.has(node.key)) continue;

    const parentId = node.parentKey ?? null;
    const branches = branched.get(node.key);

    if (!branches) {
      items.push({
        id: node.key,
        sourceKey: node.key,
        kind: node.kind,
        parentId,
        name: node.name,
        description: node.description ?? null,
        owner: node.owner ?? null,
        acceptanceCriteria: node.acceptanceCriteria ?? null,
        destination: null,
        durationDays: node.durationDays ?? null,
        dependsOn: resolveDeps(node, null),
        isContainer: false,
      });
      continue;
    }

    /*
      La etapa ramificada queda como contenedor sin duración propia: sus fechas
      son la envolvente de sus ramas.

      Y **no declara dependencias propias**. Las precedencias reales las llevan
      las ramas, una por destino; repetirlas en el contenedor no agrega
      información y sí agrega ruido: como cada destino dura distinto, el
      contenedor de una etapa termina después de que arranca el de la siguiente
      —el tránsito a Argentina sigue en curso cuando México ya salió a la
      venta—, y el Gantt dibujaría esa flecha como un conflicto que no existe.

      Para el cronograma da igual: `scheduleForward` ignora el `dependsOn` de un
      contenedor, porque sus fechas salen de sus ramas.
    */
    items.push({
      id: node.key,
      sourceKey: node.key,
      kind: node.kind,
      parentId,
      name: node.name,
      description: node.description ?? null,
      owner: node.owner ?? null,
      acceptanceCriteria: node.acceptanceCriteria ?? null,
      destination: null,
      durationDays: null,
      dependsOn: [],
      isContainer: true,
    });

    for (const destination of branches) {
      const { durationDays } = durationFor(node, destination);
      items.push({
        id: `${node.key}@${destination}`,
        sourceKey: node.key,
        kind: "SUBTASK",
        parentId: node.key,
        name: `${node.name} · ${destination}`,
        description: null,
        owner: node.owner ?? null,
        acceptanceCriteria: null,
        destination,
        durationDays,
        dependsOn: resolveDeps(node, destination),
        isContainer: false,
      });
    }
  }

  return items;
}

export type Schedule = Map<string, { start: number; end: number }>;

/**
 * Cálculo hacia adelante, en días corridos desde el arranque del proyecto.
 *
 * El inicio de una unidad es el máximo de los fines de sus predecesoras, y cero
 * cuando no tiene ninguna. Dos tareas que dependen de la misma predecesora
 * arrancan el mismo día: el paralelismo no se declara, sale de que ninguna
 * depende de la otra.
 *
 * Son días corridos, sin calendario laboral. El proceso está dominado por
 * esperas de terceros —45 días de un laboratorio, 75 de un barco— donde el fin
 * de semana no significa nada, y las planillas de origen ya cuentan así.
 *
 * El contenedor de una etapa ramificada no tiene duración: arranca cuando
 * arranca su primera rama y termina cuando termina la última.
 */
export function scheduleForward(items: PlannedItem[]): Schedule {
  const byId = new Map(items.map((i) => [i.id, i]));
  const childrenOfContainer = new Map<string, string[]>();
  for (const item of items) {
    if (item.destination && item.parentId) {
      const list = childrenOfContainer.get(item.parentId) ?? [];
      list.push(item.id);
      childrenOfContainer.set(item.parentId, list);
    }
  }

  const schedule: Schedule = new Map();
  const visiting = new Set<string>();

  const resolve = (id: string): { start: number; end: number } => {
    const cached = schedule.get(id);
    if (cached) return cached;

    const item = byId.get(id);
    if (!item) return { start: 0, end: 0 };

    // El validador ya rechaza los ciclos al guardar la plantilla. Acá la guarda
    // existe para no colgar el proceso si alguna vez entra uno por otra puerta.
    if (visiting.has(id)) return { start: 0, end: 0 };
    visiting.add(id);

    let start = 0;
    for (const dep of item.dependsOn) {
      start = Math.max(start, resolve(dep).end);
    }

    let end: number;
    const branches = childrenOfContainer.get(id);
    if (branches && branches.length > 0) {
      const spans = branches.map((b) => resolve(b));
      start = Math.min(...spans.map((s) => s.start));
      end = Math.max(...spans.map((s) => s.end));
    } else {
      end = start + (item.durationDays ?? 0);
    }

    visiting.delete(id);
    const span = { start, end };
    schedule.set(id, span);
    return span;
  };

  for (const item of items) resolve(item.id);

  // Las fases envuelven a sus tareas: su barra es de dónde a dónde va la fase,
  // y eso sólo se sabe una vez calculadas las hijas.
  for (const item of items) {
    if (item.kind !== "PHASE") continue;
    const hijas = items.filter((i) => i.parentId === item.id);
    if (hijas.length === 0) continue;
    const spans = hijas.map((h) => schedule.get(h.id)!).filter(Boolean);
    if (spans.length === 0) continue;
    schedule.set(item.id, {
      start: Math.min(...spans.map((s) => s.start)),
      end: Math.max(...spans.map((s) => s.end)),
    });
  }

  return schedule;
}

/** Suma días corridos a una fecha, sin tocar la hora. */
export function addDays(date: Date, days: number): Date {
  const out = new Date(date.getTime());
  out.setDate(out.getDate() + days);
  return out;
}
