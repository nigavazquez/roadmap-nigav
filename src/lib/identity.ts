/**
 * Alta por identidad cuando puede haber un registro eliminado ocupándola.
 *
 * La base no sabe nada del borrado lógico: para ella una fila marcada como
 * eliminada sigue ocupando su nombre. Para las identidades que escribe una
 * persona eso se resolvió con índices únicos parciales, así que un nombre
 * liberado se puede volver a usar. Pero queda la otra mitad: cuando lo que
 * había era *lo mismo* que se está volviendo a cargar —el importador que corre
 * por segunda vez, el seed que se vuelve a ejecutar—, crear un segundo registro
 * es peor que recuperar el primero, porque parte en dos la historia.
 *
 * De ahí la regla: **buscar incluyendo lo eliminado y restaurar, no duplicar.**
 *
 * No se usa en el alta desde la interfaz. Ahí la intención no se puede adivinar:
 * "quiero recuperar el squad que borré" y "quiero uno nuevo que se llama igual"
 * son cosas distintas, y la aplicación pregunta en vez de decidir.
 */

/**
 * Desactiva el filtro de borrado lógico en una lectura.
 *
 * La extensión sólo inyecta `deletedAt: null` cuando el llamador no dijo nada
 * sobre esa columna. `{ not: undefined }` se serializa como un filtro vacío,
 * que alcanza a todas las filas: es la forma de decir "mirá también lo
 * eliminado" sin escribir SQL a mano. Tiene nombre porque escrito al pie de la
 * letra no se entiende, y hay tests que lo fijan.
 *
 * Sobre un cliente sin la extensión —el importador usa uno— no filtra nada, con
 * lo cual da igual pasarlo: el resultado es el mismo por los dos caminos.
 */
export const INCLUYENDO_ELIMINADOS = { not: undefined } as const;

/**
 * El delegado que recibe la función —`prisma.squad`, `prisma.roadmap`—, escrito
 * sin tipar.
 *
 * Los delegados de Prisma llevan sus propios tipos de argumento por modelo, y
 * ninguna firma estructural los abarca a todos: describirla en forma genérica
 * termina en un tipo que ningún delegado concreto satisface. El `any` queda
 * encerrado acá; hacia afuera la función devuelve el registro con su tipo, que
 * es lo que importa en cada sitio que la usa.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Delegate = any;

/**
 * Devuelve el registro que ocupa `identity`, creándolo si no está y
 * restaurándolo si estaba eliminado.
 *
 * @param identity campos que definen la identidad — el nombre, o el par año y
 *   trimestre. Se busca por ellos **sin** filtrar lo eliminado.
 * @param create datos con los que crearlo si no existe ninguno.
 * @param onRestore qué escribir además de `deletedAt: null` al restaurar. Por
 *   defecto no se pisa nada: lo que había vuelve como estaba.
 */
export async function findOrRestore<T extends { id: string; deletedAt: Date | null }>(
  delegate: Delegate,
  identity: Record<string, unknown>,
  create: Record<string, unknown>,
  onRestore: Record<string, unknown> = {}
): Promise<{ record: T; outcome: "found" | "restored" | "created" }> {
  const existente: T | null = await delegate.findFirst({
    where: { ...identity, deletedAt: INCLUYENDO_ELIMINADOS },
  });
  if (existente) {
    if (existente.deletedAt === null) return { record: existente, outcome: "found" };
    const record: T = await delegate.update({
      where: { id: existente.id },
      data: { deletedAt: null, ...onRestore },
    });
    return { record, outcome: "restored" };
  }
  const record: T = await delegate.create({ data: create });
  return { record, outcome: "created" };
}
