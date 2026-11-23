/**
 * Fragmentos de `where` para acotar por alcance.
 *
 * Reciben el **conjunto** de squads visibles y no uno solo, porque la unidad de
 * visibilidad es la tribu y una tribu abarca varios squads. `undefined` es "sin
 * límite" y devuelve `{}`; un arreglo vacío **sí filtra** y deja todo afuera,
 * que es lo correcto para una tribu sin squads —inventarle acceso sería lo
 * contrario de para qué existe esto—.
 *
 * No importa Prisma: son objetos planos y se prueban sin base.
 */
export function squadWhere(squadIds?: string[] | null) {
  return squadIds ? { squadId: { in: squadIds } } : {};
}

/** Para un `where` de proyecto: acota por el roadmap al que pertenece. */
export function projectScope(squadIds?: string[] | null) {
  return squadIds ? { roadmap: squadWhere(squadIds) } : {};
}

/** Para un `where` de tarea: acota por el proyecto y su roadmap. */
export function taskScope(squadIds?: string[] | null) {
  return squadIds ? { project: { roadmap: squadWhere(squadIds) } } : {};
}
