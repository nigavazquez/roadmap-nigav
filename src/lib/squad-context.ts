import "server-only";
import { cookies } from "next/headers";

export const SQUAD_COOKIE = "activeSquadId";

export type ActiveSquad = {
  /** El squad elegido en el selector, dentro de lo permitido. `null` = todos los suyos. */
  squadId: string | null;
  squad: { id: string; name: string; tribes: string[] } | null;
  /**
   * Los squads que hay que filtrar. `undefined` = sin filtro, y sólo ocurre
   * cuando la persona no tiene tribu (el caso de administración).
   *
   * Es lo que las consultas tienen que usar. `squadId` es qué eligió mirar;
   * esto es qué le está permitido ver, con la elección ya aplicada adentro.
   */
  scopeIds: string[] | undefined;
  /**
   * Lo que la persona **puede** ver, sin la elección del selector aplicada:
   * los squads de su tribu. `undefined` = sin límite (administración).
   *
   * Es distinto de `scopeIds` y la diferencia importa. `scopeIds` es un filtro
   * de pantalla: elegir un squad recorta el listado. Esto es el permiso, y es
   * lo que tienen que mirar las vistas de detalle, a las que se llega por un
   * enlace y no por el listado: con el selector puesto en un squad, abrir el
   * proyecto de otro squad de la misma tribu tiene que funcionar —está
   * permitido—, y sería absurdo que dijera que no existe porque hay un filtro
   * puesto en otra pantalla.
   */
  allowedIds: string[] | undefined;
  /** Su tribu, para poder decirlo en la interfaz. */
  tribe: string | null;
};

/**
 * Lógica pura de resolución del squad activo. `null` = "Todos los squads".
 * Si la cookie apunta a un squad inexistente/borrado (squad === null), cae a "All".
 */
export function resolveActiveSquad(
  cookieValue: string | undefined,
  squad: { id: string; name: string; tribes: string[] } | null,
  /**
   * Squads permitidos. `null` = sin límite (administración); un arreglo
   * **vacío** = no ve nada, que es el caso de quien no tiene squad. Los dos son
   * distintos y la diferencia importa: `[]` filtra y `null` no.
   */
  allowed: string[] | null = null
): ActiveSquad {
  const tribe = null;
  // Elegir acota; nunca amplía. Una cookie que nombre un squad de otra tribu se
  // ignora, que es lo que impide saltarse el alcance editándola a mano.
  const elegido =
    cookieValue && squad && (!allowed || allowed.includes(squad.id))
      ? squad
      : null;
  return {
    squadId: elegido?.id ?? null,
    squad: elegido,
    scopeIds: elegido ? [elegido.id] : (allowed ?? undefined),
    allowedIds: allowed ?? undefined,
    tribe,
  };
}

/**
 * Resuelve el squad activo desde la cookie, validando contra la DB.
 *
 * El límite —qué squads le están permitidos— **no se calcula acá**: se pide a
 * `scopeFor`, que es el mismo resolver que usa el servidor MCP. Antes cada
 * superficie lo derivaba por su cuenta y eso era garantizar que en algún momento
 * difieran: la misma persona vería cosas distintas según por dónde preguntara.
 */
export async function getActiveSquad(): Promise<ActiveSquad> {
  const { prisma } = await import("@/lib/prisma");
  const { getCurrentUser } = await import("@/lib/rbac/session");
  const { scopeFor } = await import("@/lib/scope");

  const user = await getCurrentUser();
  const row = user
    ? await prisma.user.findFirst({
        where: { id: user.id },
        select: { squadId: true, role: true },
      })
    : null;

  const store = await cookies();
  const cookieValue = store.get(SQUAD_COOKIE)?.value;

  const scope = await scopeFor(
    { squadId: row?.squadId ?? null, role: row?.role },
    cookieValue ?? null
  );

  const squad = cookieValue
    ? await prisma.squad.findFirst({
        where: { id: cookieValue, isActive: true },
        select: { id: true, name: true, tribes: true },
      })
    : null;

  return {
    ...resolveActiveSquad(cookieValue, squad, scope.squadIds),
    tribe: scope.tribe,
  };
}

/**
 * Roadmap "actual" de un squad: aquel cuyo rango de fechas contiene hoy; si
 * ninguno matchea, el más reciente por (año, trimestre). `null` si el squad no
 * tiene roadmaps.
 */
export async function getCurrentRoadmapId(squadId: string): Promise<string | null> {
  const { prisma } = await import("@/lib/prisma");
  const roadmaps = await prisma.roadmap.findMany({
    where: { squadId },
    orderBy: [{ year: "desc" }, { quarter: "desc" }],
    select: { id: true, startDate: true, endDate: true },
  });
  if (roadmaps.length === 0) return null;
  const now = new Date();
  const current = roadmaps.find(
    (r) => r.startDate && r.endDate && r.startDate <= now && now <= r.endDate
  );
  return (current ?? roadmaps[0]).id;
}

/**
 * roadmapId efectivo para el selector de una sección:
 * - Si el usuario ya eligió en la URL (incluido "" = "Todos los roadmaps"), se respeta.
 * - Si NO eligió y hay un squad puntual activo → el roadmap actual de ese squad.
 * - Con "Todos los squads" (`activeSquadId` null) y sin elección → sin filtro.
 * El valor devuelto se usa TANTO para la query COMO para el `defaultValue` del selector.
 */
export async function resolveDefaultRoadmapId(
  activeSquadId: string | null,
  spRoadmapId: string | undefined
): Promise<string | undefined> {
  if (spRoadmapId !== undefined) return spRoadmapId || undefined;
  if (activeSquadId) return (await getCurrentRoadmapId(activeSquadId)) ?? undefined;
  return undefined;
}
