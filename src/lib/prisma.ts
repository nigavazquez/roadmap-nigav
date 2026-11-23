import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Cliente Prisma (Prisma 7 + driver adapter para node-postgres).
 *
 * - Runtime: usa DATABASE_URL.
 * - Migraciones: se configuran aparte en prisma.config.ts con DATABASE_URL_UNPOOLED.
 *
 * Hoy las dos apuntan al mismo Postgres, el del contenedor de al lado en EC2.
 * Están separadas porque no siempre fue así —cuando la base estaba en Supabase,
 * la primera era la pooled del puerto 6543 y la segunda la directa— y porque
 * volver a un proveedor con pooler no tiene por qué costar un cambio de código.
 *
 * Incluye una extensión de eliminación lógica (soft delete):
 *  - Las lecturas excluyen automáticamente los registros con `deletedAt` != null.
 *  - `delete` / `deleteMany` se convierten en un `update` que setea `deletedAt`.
 *  Para incluir eliminados en una consulta, especificá `where.deletedAt` explícitamente.
 */

// Modelos que soportan eliminación lógica (tienen columna `deletedAt`).
const SOFT_DELETE_MODELS = new Set<string>([
  "User",
  "Roadmap",
  "Squad",
  "Category",
  "Project",
  "Phase",
  "Task",
  "Milestone",
  "Risk",
  "Blocker",
  "Kpi",
  "Comment",
  "AdHocRequest",
  "WishlistRound",
  "WishlistItem",
]);

const READ_OPERATIONS = new Set<string>([
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

// Operaciones que devuelven registros y pueden traer relaciones anidadas
// (include/select). En todas ellas hay que filtrar los soft-deleted anidados.
const NESTED_READ_OPERATIONS = new Set<string>([
  ...READ_OPERATIONS,
  "findUnique",
  "findUniqueOrThrow",
]);

// Nombres de relaciones "a-muchos" que apuntan a modelos con soft-delete.
// Las relaciones "a-uno" (project, phase, parent, owner, category…) no se
// filtran: Prisma no admite `where` en includes a-uno y no es el caso de uso.
const SOFT_DELETE_RELATIONS = new Set<string>([
  "tasks",
  "subtasks",
  "phases",
  "milestones",
  "risks",
  "blockers",
  "kpis",
  "comments",
  "projects",
  "roadmaps",
  "adHocRequests",
  // Los pedidos de una ronda: sin esto, un pedido eliminado seguiría contando en
  // el tablero de la ronda y en sus conteos.
  "items",
]);

function delegateName(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

type AnyRecord = Record<string, unknown>;

/** Agrega `deletedAt: null` al `where` si no fue especificado explícitamente. */
function mergeDeletedFilter(value: unknown): AnyRecord {
  if (value === true || value === undefined) {
    return { where: { deletedAt: null } };
  }
  if (typeof value === "object" && value !== null) {
    const v = { ...(value as AnyRecord) };
    const where = (v.where ?? {}) as AnyRecord;
    if (where.deletedAt === undefined) {
      v.where = { ...where, deletedAt: null };
    }
    injectNestedFilters(v);
    return v;
  }
  return value as AnyRecord;
}

/**
 * Recorre `include`/`select` (y `_count.select`) del árbol de argumentos e
 * inyecta `deletedAt: null` en toda relación a-muchos con soft-delete. Necesario
 * porque las extensiones de query de Prisma solo interceptan la operación de
 * nivel superior, no las lecturas anidadas ni los conteos de relaciones.
 */
function injectNestedFilters(node: AnyRecord): void {
  for (const key of ["include", "select"] as const) {
    const block = node[key] as AnyRecord | undefined;
    if (!block || typeof block !== "object") continue;

    for (const [rel, val] of Object.entries(block)) {
      if (rel === "_count") {
        const sel = (val as AnyRecord)?.select as AnyRecord | undefined;
        if (sel) {
          for (const [crel, cval] of Object.entries(sel)) {
            if (SOFT_DELETE_RELATIONS.has(crel)) {
              sel[crel] = mergeDeletedFilter(cval);
            }
          }
        }
        continue;
      }
      if (SOFT_DELETE_RELATIONS.has(rel)) {
        block[rel] = mergeDeletedFilter(val);
      } else if (typeof val === "object" && val !== null) {
        // Relación a-uno u objeto anidado: recorrer por si contiene relaciones
        // a-muchos con soft-delete más adentro.
        injectNestedFilters(val as AnyRecord);
      }
    }
  }
}


/**
 * Hijos que Postgres habría borrado en cascada, si el borrado fuera real.
 *
 * `onDelete: Cascade` lo ejecuta la base **al borrar la fila**. Como acá borrar
 * se convierte en marcar, la fila nunca se va y la cascada nunca corre: el
 * proyecto desaparecía de su listado y sus tareas seguían apareciendo en el
 * tablero, sus riesgos en el panel, sus hitos en el calendario y sus horas
 * contando en la capacidad del sprint.
 *
 * La tabla está copiada del esquema, y es la lista completa de relaciones
 * `onDelete: Cascade` cuyos dos extremos tienen borrado lógico. Si agregás una
 * relación en cascada entre dos modelos con `deletedAt`, va acá también.
 *
 * Vive en la extensión y no en los servicios a propósito: así vale para todo
 * camino de borrado —la interfaz, el MCP, un script— sin que haya que
 * acordarse en cada uno.
 */
const CASCADE_ON_SOFT_DELETE: Record<string, { model: string; fk: string }[]> = {
  Roadmap: [{ model: "Project", fk: "roadmapId" }],
  Project: [
    { model: "Phase", fk: "projectId" },
    { model: "Task", fk: "projectId" },
    { model: "Milestone", fk: "projectId" },
    { model: "Risk", fk: "projectId" },
    { model: "Blocker", fk: "projectId" },
    { model: "Kpi", fk: "projectId" },
    { model: "Comment", fk: "projectId" },
  ],
  // Las subtareas se resuelven por `parentId`, que es recursivo: un subárbol de
  // cualquier profundidad se marca entero.
  Task: [
    { model: "Task", fk: "parentId" },
    { model: "Blocker", fk: "taskId" },
    { model: "Comment", fk: "taskId" },
  ],
};

/*
  `AdHocRequest` no está en la tabla aunque cuelgue de un proyecto: su relación
  es `onDelete: SetNull`, o sea que la base la dejaría viva. Un pedido fuera de
  plan sobrevive al proyecto que lo motivó, y eso es deliberado.
*/


/**
 * Marca como eliminados los hijos en cascada de las filas ya identificadas.
 *
 * Recibe los identificadores en vez del `where` original porque el `where` de
 * un `deleteMany` puede ser cualquier cosa, y los hijos se buscan por clave
 * foránea. Recorre en profundidad, así que un roadmap arrastra sus proyectos,
 * y cada proyecto sus tareas con todo su subárbol.
 *
 * **Marca** sólo lo que todavía está vivo, pero **recorre** también lo que ya
 * estaba eliminado.
 *
 * Lo primero es lo que hace que la fecha signifique algo: una tarea que alguien
 * borró la semana pasada conserva **su** fecha, y no la del día en que se borró
 * el proyecto; sin eso, restaurar el proyecto resucitaría cosas que nadie quiso
 * devolver.
 *
 * Lo segundo es una lección de producción: un roadmap cuyo proyecto ya estaba
 * eliminado tenía, por debajo de ese proyecto, tareas vivas de antes del
 * arreglo. Frenando en el proyecto no se alcanzaban nunca.
 */
async function cascadeSoftDelete(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  base: any,
  model: string,
  ids: string[],
  deletedAt: Date,
  /**
   * Identificadores ya recorridos. Antes el recorrido se acotaba solo, porque
   * sólo bajaba por lo que estaba vivo y marcarlo lo sacaba de la vuelta
   * siguiente. Ahora que baja también por lo eliminado hace falta llevar la
   * cuenta, o una relación a sí misma con un ciclo no terminaría nunca.
   */
  visitados: Set<string> = new Set()
): Promise<void> {
  const hijos = CASCADE_ON_SOFT_DELETE[model];
  if (!hijos || ids.length === 0) return;

  for (const { model: hijo, fk } of hijos) {
    // Se traen TODOS los hijos, incluidos los que ya estaban eliminados: se los
    // saltea al escribir, pero hay que seguir bajando por ellos. Un roadmap
    // cuyo proyecto ya estaba borrado tiene, por debajo, tareas que quedaron
    // vivas de antes; si la cascada frenara en el proyecto, esas tareas nunca
    // se alcanzarían. Pasó en producción.
    const filas = await base[delegateName(hijo)].findMany({
      where: { [fk]: { in: ids } },
      select: { id: true, deletedAt: true },
    });
    if (filas.length === 0) continue;

    const vivos = filas
      .filter((r: { deletedAt: Date | null }) => r.deletedAt === null)
      .map((r: { id: string }) => r.id);
    if (vivos.length > 0) {
      await base[delegateName(hijo)].updateMany({
        where: { id: { in: vivos } },
        data: { deletedAt },
      });
    }

    const porRecorrer = filas
      .map((r: { id: string }) => r.id)
      .filter((id: string) => !visitados.has(id));
    for (const id of porRecorrer) visitados.add(id);
    await cascadeSoftDelete(base, hijo, porRecorrer, deletedAt, visitados);
  }
}

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "Missing DATABASE_URL environment variable (see .env.example)."
    );
  }

  const adapter = new PrismaPg({ connectionString });

  const base = new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["error", "warn"]
        : ["error"],
  });

  return base.$extends({
    name: "soft-delete",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const isSoftDeleteModel = Boolean(model && SOFT_DELETE_MODELS.has(model));

          // delete -> soft delete, arrastrando lo que la base habría arrastrado
          if (isSoftDeleteModel && operation === "delete") {
            const a = args as { where: unknown };
            const deletedAt = new Date();
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const delegado = (base as any)[delegateName(model!)];
            const fila = await delegado.update({
              where: a.where,
              data: { deletedAt },
            });
            await cascadeSoftDelete(base, model!, [fila.id], deletedAt);
            return fila;
          }

          // deleteMany -> soft delete masivo, con la misma cascada
          if (isSoftDeleteModel && operation === "deleteMany") {
            const a = (args ?? {}) as { where?: unknown };
            const deletedAt = new Date();
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const delegado = (base as any)[delegateName(model!)];
            // Los identificadores se leen antes de marcar: después ya no se
            // distinguen de los que alguien había borrado en otro momento.
            const objetivo = await delegado.findMany({
              where: { ...((a.where ?? {}) as object), deletedAt: null },
              select: { id: true },
            });
            const ids = objetivo.map((r: { id: string }) => r.id);
            const res = await delegado.updateMany({
              where: { id: { in: ids } },
              data: { deletedAt },
            });
            await cascadeSoftDelete(base, model!, ids, deletedAt);
            return res;
          }

          // Lecturas: filtrar soft-deleted. En el nivel superior (si el modelo
          // soporta soft-delete) y en TODA relación anidada a-muchos.
          if (NESTED_READ_OPERATIONS.has(operation)) {
            const nextArgs = { ...((args ?? {}) as Record<string, unknown>) };

            if (isSoftDeleteModel && READ_OPERATIONS.has(operation)) {
              const where = (nextArgs.where ?? {}) as Record<string, unknown>;
              if (where.deletedAt === undefined) {
                nextArgs.where = { ...where, deletedAt: null };
              }
            }

            injectNestedFilters(nextArgs);
            return query(nextArgs);
          }

          return query(args);
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma?: ExtendedPrismaClient;
};

export const prisma: ExtendedPrismaClient =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
