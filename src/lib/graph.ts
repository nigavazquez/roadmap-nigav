/**
 * Dos preguntas sobre un grafo de dependencias: si se muerde la cola, y en qué
 * orden hay que recorrerlo.
 *
 * Vive acá y no dentro de un módulo porque ya hay dos grafos de dependencias en
 * el dominio —las etapas de una plantilla de proceso y los pedidos de una
 * ronda— y van a ser tres. La lógica es la misma; lo que cambia es qué se hace
 * con la respuesta.
 *
 * El grafo se pasa como un mapa de clave a las claves de las que **depende**.
 * Una dependencia hacia una clave que no está en el mapa se ignora: puede ser
 * algo externo, y no es este archivo el que decide si eso está bien.
 *
 * Edge-safe: sin Prisma ni `server-only`.
 */

/** Clave → claves de las que depende. */
export type DependencyGraph = ReadonlyMap<string, readonly string[]>;

/**
 * Los ciclos del grafo, cada uno como la lista de claves en el orden en que se
 * muerden la cola.
 *
 * Reporta el lazo completo y no un "hay un ciclo" porque lo único accionable es
 * saber dónde cortarlo: buscarlo a mano entre cuarenta y siete etapas, o entre
 * ciento veintinueve pedidos, es justamente lo que nadie hace.
 *
 * Un mismo lazo se alcanza desde cualquiera de sus nodos, así que se normaliza
 * rotándolo a su clave menor para no reportarlo tantas veces como nodos tenga.
 *
 * La auto-referencia —`A` depende de `A`— **no** se reporta acá: es un caso
 * distinto, con un mensaje distinto, y quien valida lo detecta antes.
 */
export function findGraphCycles(graph: DependencyGraph): string[][] {
  const cycles: string[][] = [];
  const reported = new Set<string>();

  const WHITE = 0;
  const GREY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  for (const key of graph.keys()) color.set(key, WHITE);

  const stack: string[] = [];

  const visit = (key: string) => {
    color.set(key, GREY);
    stack.push(key);

    for (const dep of graph.get(key) ?? []) {
      if (!graph.has(dep) || dep === key) continue;

      const c = color.get(dep);
      if (c === GREY) {
        const from = stack.indexOf(dep);
        const cycle = stack.slice(from);
        const min = [...cycle].sort()[0];
        const at = cycle.indexOf(min);
        const rotated = cycle.slice(at).concat(cycle.slice(0, at));
        const id = rotated.join(">");
        if (!reported.has(id)) {
          reported.add(id);
          cycles.push(rotated);
        }
      } else if (c === WHITE) {
        visit(dep);
      }
    }

    stack.pop();
    color.set(key, BLACK);
  };

  for (const key of graph.keys()) {
    if (color.get(key) === WHITE) visit(key);
  }

  return cycles;
}

/**
 * En qué capa queda cada clave: cero si no depende de nada, y si no, una más
 * que la más profunda de sus dependencias.
 *
 * Es el mismo cálculo hacia adelante que `scheduleForward` hace con fechas
 * —el inicio de algo es el máximo de los fines de sus predecesoras— pero con
 * todas las duraciones valiendo uno. Sirve para ordenar sin hablar de días: nada
 * puede quedar por delante de aquello que lo bloquea, y dos cosas que dependen
 * de la misma tercera quedan en la misma capa, que es lo que se puede hacer en
 * paralelo.
 *
 * Tolera ciclos sin colgarse: quien entra en uno corta y devuelve lo que tiene.
 * Quien llama ya debería haberlos rechazado, pero la guarda existe para que un
 * dato viejo no tire la pantalla abajo.
 */
export function dependencyLayers(graph: DependencyGraph): Map<string, number> {
  const layers = new Map<string, number>();
  const visiting = new Set<string>();

  const resolve = (key: string): number => {
    const cached = layers.get(key);
    if (cached !== undefined) return cached;
    if (visiting.has(key)) return 0;

    visiting.add(key);
    let layer = 0;
    for (const dep of graph.get(key) ?? []) {
      if (!graph.has(dep) || dep === key) continue;
      layer = Math.max(layer, resolve(dep) + 1);
    }
    visiting.delete(key);

    layers.set(key, layer);
    return layer;
  };

  for (const key of graph.keys()) resolve(key);
  return layers;
}

/**
 * A cuántas claves habilita cada una, contando también las que habilita de
 * rebote: si `A` desbloquea a `B` y `B` a `C`, `A` desbloquea a dos.
 *
 * Es lo que permite que un pedido del que cuelgan otros tres suba en el orden
 * aunque su puntaje sea igual al de sus pares. En la planilla del Q3 ese pedido
 * existe y no tenía nada que lo distinguiera.
 */
export function unblockedCounts(graph: DependencyGraph): Map<string, number> {
  const dependents = new Map<string, string[]>();
  for (const [key, deps] of graph) {
    for (const dep of deps) {
      if (!graph.has(dep) || dep === key) continue;
      const list = dependents.get(dep) ?? [];
      list.push(key);
      dependents.set(dep, list);
    }
  }

  const counts = new Map<string, number>();
  for (const key of graph.keys()) {
    const seen = new Set<string>();
    const pending = [...(dependents.get(key) ?? [])];
    while (pending.length > 0) {
      const next = pending.pop()!;
      if (next === key || seen.has(next)) continue;
      seen.add(next);
      pending.push(...(dependents.get(next) ?? []));
    }
    counts.set(key, seen.size);
  }
  return counts;
}
