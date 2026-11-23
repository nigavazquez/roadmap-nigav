import type { Prisma } from "@prisma/client";

/**
 * Direcciones de las secciones filtrables.
 *
 * Los filtros viven en la URL —es lo que hace que un recorte se pueda compartir
 * y que el botón "atrás" signifique algo—, así que todo cambio de filtro es en
 * el fondo una navegación. Este módulo es la única forma de armar esa
 * navegación, y existe porque las tres reglas de abajo se venían escribiendo a
 * mano en cada pantalla y en cada una faltaba alguna.
 */

export type FilterParams = Record<string, string | undefined>;

/**
 * Parámetros donde el string vacío es una elección y no la ausencia de una.
 *
 * `roadmapId=""` significa "todos los roadmaps": sin él, la sección cae en el
 * roadmap en curso del squad (ver `resolveDefaultRoadmapId`). Si al armar la
 * URL se borra el vacío por ser falsy, elegir "todos" no tiene efecto y la
 * pantalla vuelve sola al roadmap del trimestre.
 */
export const EMPTY_MEANS_ALL = ["roadmapId"];

/**
 * URL de `path` con `patch` aplicado sobre los parámetros actuales.
 *
 * Tres reglas:
 *
 *   · Lo que no se toca se conserva. El orden de una tabla, la escala del
 *     Gantt y el resto de los filtros no son parte del filtro que se cambió y
 *     no tienen por qué perderse al cambiarlo.
 *   · Cambiar cualquier cosa vuelve a la página 1. Estar en la página 4 de un
 *     listado y filtrar dejaba a la vista una página que ya no existe. Un
 *     `patch` que nombra `page` es la paginación misma y se respeta.
 *   · El vacío se borra, salvo en `keepEmpty` (ver `EMPTY_MEANS_ALL`).
 */
export function filterHref(
  path: string,
  current: FilterParams,
  patch: FilterParams = {},
  keepEmpty: string[] = EMPTY_MEANS_ALL
): string {
  const merged: FilterParams = { ...current, ...patch };
  if (!("page" in patch)) merged.page = undefined;

  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value) usp.set(key, value);
    else if (value === "" && keepEmpty.includes(key)) usp.set(key, "");
  }
  const qs = usp.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Si `name` está filtrando hoy, contando el vacío que significa "todos". */
export function isFilterActive(
  params: FilterParams,
  name: string,
  keepEmpty: string[] = EMPTY_MEANS_ALL
): boolean {
  const value = params[name];
  if (value === undefined) return false;
  return value !== "" || keepEmpty.includes(name);
}

/** Si la sección está mostrando un recorte y no todo lo que hay. */
export function hasActiveFilters(
  params: FilterParams,
  names: string[]
): boolean {
  return names.some((n) => isFilterActive(params, n));
}

/**
 * El recorte por sprint, que acepta varios.
 *
 * `sprint` llega como una lista separada por comas —así viaja en la URL y así
 * se puede pegar un enlace—, con dos valores especiales: `all`, que es lo mismo
 * que no filtrar, y `backlog`, que es "sin sprint". Antes era un solo valor; una
 * lista de uno se comporta igual, con lo cual los enlaces guardados siguen
 * andando.
 *
 * `backlog` junto con sprints es una unión y no una contradicción: mirar el
 * sprint que cierra **y** lo que quedó sin ubicar es justamente la pregunta de
 * una transición.
 */
export function whereForSprints(sprint: string | undefined): Prisma.TaskWhereInput {
  const valores = (sprint ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v && v !== "all");
  if (valores.length === 0) return {};

  const backlog = valores.includes("backlog");
  const ids = valores.filter((v) => v !== "backlog");

  if (backlog && ids.length === 0) return { sprintId: null };
  if (!backlog) return { sprintId: { in: ids } };
  return { OR: [{ sprintId: null }, { sprintId: { in: ids } }] };
}
