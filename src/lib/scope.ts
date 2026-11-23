import "server-only";
import { prisma } from "@/lib/prisma";

export { squadWhere, projectScope, taskScope } from "@/lib/squad-filter";

/**
 * Qué trabajo puede ver una persona.
 *
 * Hasta acá el "squad activo" era una preferencia: salía de una cookie que cada
 * uno elegía, con todos los squads ofrecidos a todo el mundo. Servía para mirar
 * de a poco, no para limitar. Esto es lo otro: el límite.
 *
 * La unidad es la **tribu**, no el squad. Dos squads pueden compartir tribu
 * —Infraestructura IT y Platform son las dos Platforms— y separar a gente que
 * trabaja junta sería acotar de más. De ahí que el alcance sea plural: una tribu
 * abarca varios squads.
 */
export interface Scope {
  /**
   * Squads visibles. `null` = sin límite, que es el caso de la administración.
   * Un arreglo **vacío** es lo contrario: no ve nada.
   */
  squadIds: string[] | null;
  /**
   * La tribu, para poder decirla en la interfaz. Se deriva del squad de la
   * persona; `null` cuando no tiene squad, cuando ve todo, o cuando su squad
   * declara más de una tribu y no hay una sola que nombrar.
   */
  tribe: string | null;
  /**
   * Squad elegido dentro de lo visible, para mirar de a uno. Siempre es uno de
   * `squadIds`: la elección acota, nunca amplía.
   */
  activeSquadId: string | null;
}

/** Sin límite: ve todo. Es el alcance de la administración. */
export const FULL_SCOPE: Scope = {
  squadIds: null,
  tribe: null,
  activeSquadId: null,
};

/**
 * No ve nada. `squadIds: []` **sí filtra** y deja todo afuera, a diferencia de
 * `null`, que no filtra. La distinción es la que hace que el default cierre en
 * vez de abrir.
 */
export const EMPTY_SCOPE: Scope = {
  squadIds: [],
  tribe: null,
  activeSquadId: null,
};

/**
 * Los squads de una tribu. Se busca por `Squad.tribes`, que es una lista: un
 * squad puede pertenecer a más de una.
 */
export async function squadIdsOfTribe(tribe: string): Promise<string[]> {
  const rows = await prisma.squad.findMany({
    where: { tribes: { has: tribe }, isActive: true },
    select: { id: true },
  });
  return rows.map((s) => s.id);
}

/**
 * Las tribus de un squad, y con ellas todos los squads hermanos.
 *
 * Es la derivación que reemplazó a `User.tribe`. La persona declara **un** dato
 * —su squad— y de ahí sale su alcance, porque la dirección contraria no tiene
 * respuesta: `Platforms` contiene tres squads y la tribu sola no dice cuál.
 *
 * Un squad puede declarar más de una tribu. En ese caso quien lo integra ve el
 * trabajo de todas, que es coherente con que la unidad de visibilidad siga
 * siendo la tribu.
 */
async function scopeOfSquad(
  squadId: string
): Promise<{ squadIds: string[]; tribe: string | null }> {
  const squad = await prisma.squad.findFirst({
    where: { id: squadId, isActive: true },
    select: { tribes: true },
  });
  // Un squad dado de baja no acredita alcance. No es lo mismo que no tener
  // squad, pero el efecto tiene que ser el mismo: no ver trabajo ajeno.
  if (!squad || squad.tribes.length === 0) {
    return { squadIds: [squadId], tribe: null };
  }

  const rows = await prisma.squad.findMany({
    where: { tribes: { hasSome: squad.tribes }, isActive: true },
    select: { id: true },
  });
  return {
    squadIds: rows.map((s) => s.id),
    // Con varias tribus no hay una sola que nombrar; la interfaz muestra el
    // squad igual, y decir la primera sería elegir una al azar.
    tribe: squad.tribes.length === 1 ? squad.tribes[0] : null,
  };
}

/**
 * Arma el alcance de una persona, a partir de su squad.
 *
 * Quien no tiene squad **no ve trabajo**: `squadIds` vacío, que sí filtra y deja
 * todo afuera. Antes la ausencia significaba lo contrario —sin límite—, y era
 * el peor default posible: el permiso más amplio se otorgaba solo, por no
 * completar un campo, y en silencio. La vista de toda el área ahora sale del rol
 * de administración, que es una decisión que alguien toma.
 *
 * @param chosenSquadId lo que eligió en el selector. Se ignora si no está entre
 *   los visibles: elegir es acotar, y una cookie vieja o alterada a mano no
 *   puede ampliar lo que se ve.
 */
export async function scopeFor(
  user: { squadId: string | null; role?: string },
  chosenSquadId?: string | null
): Promise<Scope> {
  // La administración ve todo, y es por su rol y no por un campo sin completar.
  if (user.role === "ADMIN") {
    return { squadIds: null, tribe: null, activeSquadId: chosenSquadId ?? null };
  }

  if (!user.squadId) {
    return { squadIds: [], tribe: null, activeSquadId: null };
  }

  const { squadIds, tribe } = await scopeOfSquad(user.squadId);
  const activeSquadId =
    chosenSquadId && squadIds.includes(chosenSquadId) ? chosenSquadId : null;
  return { squadIds, tribe, activeSquadId };
}

/**
 * Los squads que hay que filtrar, resolviendo la elección contra el límite.
 *
 * `undefined` significa "no filtres", y sólo ocurre en el caso de la
 * administración. Un arreglo vacío **sí filtra**, y deja todo afuera: es lo que
 * corresponde a quien no tiene squad, porque inventarle acceso sería lo
 * contrario de lo que este alcance existe para hacer.
 */
export function effectiveSquadIds(scope: Scope): string[] | undefined {
  if (scope.activeSquadId) return [scope.activeSquadId];
  return scope.squadIds ?? undefined;
}

/**
 * El alcance de quien tiene la sesión abierta.
 *
 * Reemplaza a `getActiveSquad()` como fuente del filtro. La diferencia es la que
 * da sentido a todo esto: aquélla devolvía lo que la persona **eligió**, y ésta
 * devuelve lo que la persona **puede ver**, con la elección aplicada adentro.
 */
export async function getScope(): Promise<Scope> {
  const { cookies } = await import("next/headers");
  const { getCurrentUser } = await import("@/lib/rbac/session");
  const { SQUAD_COOKIE } = await import("@/lib/squad-context");

  const user = await getCurrentUser();
  // Sin sesión no se ve nada. Las pantallas están detrás del login, así que esto
  // es defensivo; devolver "ve todo" ante la duda sería la respuesta equivocada.
  if (!user) return EMPTY_SCOPE;

  const elegido = (await cookies()).get(SQUAD_COOKIE)?.value ?? null;
  const row = await prisma.user.findFirst({
    where: { id: user.id },
    select: { squadId: true, role: true },
  });
  return scopeFor(
    { squadId: row?.squadId ?? null, role: row?.role },
    elegido
  );
}

/**
 * Los squads que la persona puede elegir en el selector.
 *
 * Antes se ofrecían todos a todo el mundo, que es lo que convertía el selector
 * en una preferencia en vez de un límite.
 */
export async function selectableSquads(scope: Scope) {
  return prisma.squad.findMany({
    where: {
      isActive: true,
      ...(scope.squadIds ? { id: { in: scope.squadIds } } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
