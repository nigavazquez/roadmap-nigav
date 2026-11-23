/**
 * El código con el que se nombra una tarea: `PLAT-12`.
 *
 * Existe porque una tarea no se podía nombrar. El identificador interno es un
 * cuid, el título cambia, y el número que se mostraba —`externalId`— lo escribe
 * sólo el importador de Azure DevOps: las tareas creadas en la aplicación no
 * tenían ninguno. Se veía en el campo, con el número de ADO tipeado dentro de la
 * descripción porque no había dónde ponerlo.
 *
 * Dos reglas sostienen todo lo demás:
 *
 *   · **El código se congela.** Se arma al crear la tarea y se guarda entero.
 *     Mover la tarea de proyecto o renombrar la clave del proyecto no lo cambia.
 *     Componerlo en cada lectura sería más barato, pero le cambiaría el nombre a
 *     una tarea que alguien ya pegó en un chat, en un commit o en un acta, y un
 *     identificador que se reescribe solo no es un identificador.
 *   · **Todo alta asigna.** La asignación vive acá, en una función que toma el
 *     cliente de Prisma que le pasen, y no en el servicio: el importador escribe
 *     con Prisma directo a propósito —para no disparar notificaciones ni
 *     auditoría— y si la asignación viviera en el servicio, la mitad de las
 *     tareas del sistema volverían a nacer sin número.
 *
 * No importa `server-only`: los scripts de importación la usan desde Node.
 */

import { INCLUYENDO_ELIMINADOS } from "./identity";

/** Formato de la clave de un proyecto, tal como se valida en el formulario. */
export const PROJECT_KEY_RE = /^[A-Z0-9]{2,8}$/;

/** Caracteres que se toman del nombre para derivar la clave. */
const KEY_LENGTH = 4;

/** Cuando el nombre no aporta ni dos caracteres utilizables. */
const KEY_FALLBACK = "PRJ";

export function isProjectKey(value: string): boolean {
  return PROJECT_KEY_RE.test(value);
}

/**
 * Raíz de la clave a partir del nombre del proyecto.
 *
 * Sin acentos, sólo alfanuméricos, los primeros cuatro en mayúscula. Espeja el
 * bucle de relleno de la migración `20260904120000_codigo_de_tarea_y_etiquetas`:
 * si las dos derivaciones no coincidieran, dos proyectos con el mismo nombre
 * tendrían prefijos distintos según cuándo se crearon, sin ningún motivo.
 */
export function projectKeyFromName(name: string): string {
  const raiz = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, KEY_LENGTH)
    .toUpperCase();
  return raiz.length < 2 ? KEY_FALLBACK : raiz;
}

/**
 * La primera clave libre a partir de una raíz: `PLAT`, `PLAT2`, `PLAT3`…
 *
 * El sufijo empieza en 2 porque la primera es la raíz sola, que es la que se
 * quiere: el número aparece sólo cuando hay competencia por el nombre.
 */
export function nextFreeKey(base: string, taken: Iterable<string>): string {
  const ocupadas = new Set(taken);
  if (!ocupadas.has(base)) return base;
  for (let n = 2; n < 10000; n += 1) {
    const candidata = `${base}${n}`;
    if (!ocupadas.has(candidata)) return candidata;
  }
  // Diez mil proyectos con el mismo nombre no es un caso; que la función no
  // devuelva nada, sí lo sería.
  throw new Error(`No free key for the root ${base}.`);
}

/**
 * El cliente de Prisma, escrito sin tipar.
 *
 * Se recibe en vez de importarse porque la asignación tiene que poder correr
 * dentro de la transacción de quien llama —el alta del formulario y el
 * importador—, y los tipos de transacción de Prisma no son compatibles con el
 * del cliente. El `any` queda encerrado acá; hacia afuera la función devuelve
 * una cadena, que es lo que importa. Mismo criterio que `findOrRestore`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

/**
 * Devuelve la clave del proyecto, derivándola y guardándola si no tenía.
 *
 * Es la red que evita el problema original: un camino de alta que no pasa por el
 * formulario —el importador, un script, una fixture— dejaría el proyecto sin
 * clave y la tarea sin número. Acá la clave se asegura en el momento en que hace
 * falta, así que ese camino no existe.
 */
export async function ensureProjectKey(
  client: Client,
  projectId: string
): Promise<string> {
  const project = await client.project.findFirst({
    where: { id: projectId, deletedAt: INCLUYENDO_ELIMINADOS },
    select: { id: true, name: true, key: true },
  });
  if (!project) throw new Error(`Project ${projectId} does not exist.`);
  if (project.key) return project.key;

  const otros: { key: string | null }[] = await client.project.findMany({
    where: { deletedAt: INCLUYENDO_ELIMINADOS, NOT: { key: null } },
    select: { key: true },
  });
  const key = nextFreeKey(
    projectKeyFromName(project.name),
    otros.map((p) => p.key).filter((k): k is string => !!k)
  );
  await client.project.update({ where: { id: projectId }, data: { key } });
  return key;
}

/** Cuántas veces se reintenta ante un código ya ocupado. */
const MAX_INTENTOS = 5;

/**
 * Aparta el siguiente código del proyecto y lo devuelve.
 *
 * El número sale de `Project.taskSeq`, que se incrementa con `increment` —una
 * sola sentencia, atómica en Postgres— y no de un `max()` sobre las tareas: con
 * dos altas simultáneas, leer el máximo y sumar uno le da el mismo número a las
 * dos.
 *
 * El reintento cubre el único caso en que el contador no alcanza: una clave que
 * quedó libre al renombrar un proyecto y que otro proyecto tomó después, con lo
 * cual su serie puede pisar códigos que ya existen. El `unique` de la columna lo
 * haría fallar; acá se avanza hasta encontrar libre.
 */
export async function allocateTaskCode(
  client: Client,
  projectId: string
): Promise<string> {
  const key = await ensureProjectKey(client, projectId);
  for (let intento = 0; intento < MAX_INTENTOS; intento += 1) {
    const { taskSeq } = await client.project.update({
      where: { id: projectId },
      data: { taskSeq: { increment: 1 } },
      select: { taskSeq: true },
    });
    const code = `${key}-${taskSeq}`;
    const ocupado = await client.task.findFirst({
      where: { code, deletedAt: INCLUYENDO_ELIMINADOS },
      select: { id: true },
    });
    if (!ocupado) return code;
  }
  throw new Error(
    `Could not reserve a free code for project ${projectId}.`
  );
}
