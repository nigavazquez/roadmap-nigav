import "server-only";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import { can, type Action } from "./permissions";
import type { GlobalRoleName } from "@/config/enums";

/**
 * Autorización: qué puede hacer una persona ya identificada.
 *
 * Vive separado de `session.ts` —que resuelve *quién* está identificado— porque
 * eso importa Auth.js y, con él, medio Next. El servidor MCP y los scripts
 * autorizan sin request ni cookie, y no tendría sentido que arrastren el
 * proveedor de login para preguntar si alguien puede editar una tarea.
 */
export interface CurrentUser {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: GlobalRoleName;
}

function bootstrapAdmins(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Rol efectivo de una persona: el de la base, salvo que su email esté en
 * ADMIN_EMAILS.
 *
 * Está afuera de `getCurrentUser` porque el servidor MCP resuelve su actor sin
 * sesión —no hay cookie— y tiene que darle exactamente el mismo rol que le
 * daría la app. Duplicar la regla era garantizar que en algún momento difieran.
 */
export function effectiveRole(email: string, dbRole: string): GlobalRoleName {
  return bootstrapAdmins().includes(email.toLowerCase())
    ? "ADMIN"
    : (dbRole as GlobalRoleName);
}


/*
  Acá vivían seis consultas: el rol de la persona dentro de un proyecto y cinco
  formas de preguntar si figuraba en `Squad.leadId` —por roadmap, por proyecto,
  por squad, por tribu, y "por alguno"—. Todas contestaban la misma pregunta que
  ahora contesta el rol global, y contestarla contra la base en cada escritura
  costaba una consulta por autorización.

  Lo que queda de aquello es el techo de alcance, que sigue estando acá abajo
  porque no lo reemplaza ningún rol: dice hasta dónde llega una persona, no qué
  puede hacer.
*/

/**
 * Los squads que la persona puede ver, para usar como **techo de escritura**.
 *
 * Sale del mismo resolver que la lectura (`scopeFor`), que es la única forma de
 * que las dos respuestas no puedan divergir. `null` = sin techo, que es el caso
 * de administración.
 */
async function scopeCeiling(user: CurrentUser): Promise<string[] | null> {
  const { scopeFor } = await import("@/lib/scope");
  const row = await prisma.user.findFirst({
    where: { id: user.id },
    select: { squadId: true },
  });
  const scope = await scopeFor({
    squadId: row?.squadId ?? null,
    role: user.role,
  });
  return scope.squadIds;
}

/** A qué squad pertenece el recurso sobre el que se quiere actuar. */
async function squadOfTarget(opts: {
  projectId?: string;
  roadmapId?: string;
  squadId?: string;
}): Promise<string | null | undefined> {
  if (opts.squadId) return opts.squadId;
  if (opts.roadmapId) {
    const r = await prisma.roadmap.findFirst({
      where: { id: opts.roadmapId },
      select: { squadId: true },
    });
    return r?.squadId;
  }
  if (opts.projectId) {
    const p = await prisma.project.findFirst({
      where: { id: opts.projectId },
      select: { roadmap: { select: { squadId: true } } },
    });
    return p?.roadmap?.squadId;
  }
  return undefined;
}

/**
 * Valida una acción para un usuario ya autenticado.
 *
 * Aplica **dos** cosas distintas y las dos tienen que dar verde:
 *
 *  - El **permiso**: qué habilita su rol global.
 *  - El **alcance**: hasta dónde llega la persona. Sobre trabajo que no puede
 *    ver, tampoco puede escribir.
 *
 * El techo va acá y no en cada operación a propósito. Estaba repartido —cuatro
 * herramientas del servidor MCP lo verificaban y nueve no—, y así se llegó a que
 * pedir el detalle de una tarea respondiera "no existe" mientras modificarla
 * funcionaba. Puesto en el único lugar por donde pasan las dos superficies, una
 * operación nueva lo hereda sin que nadie se acuerde de agregarlo.
 */
export async function assertCan(
  user: CurrentUser,
  action: Action,
  /**
   * Dónde vive el recurso. Ya no sirve para resolver ningún rol —eso lo dice
   * `user.role`—, sólo para ubicarlo bajo el techo de alcance. Sigue habiendo
   * cuatro formas de decirlo porque no todo cuelga de un proyecto: un pedido
   * apunta a una tribu y un roadmap a un squad.
   */
  opts: {
    projectId?: string;
    roadmapId?: string;
    squadId?: string;
    tribe?: string;
  } = {}
): Promise<void> {
  /*
    El techo primero: si el recurso está fuera de alcance no hace falta preguntar
    por el rol, y además así el motivo del rechazo es el correcto.

    Pertenecer al proyecto no levanta el techo. Es deliberado: si alguien tiene
    que trabajar en otra tribu, lo que corresponde es que su squad declare esa
    tribu, no que la escritura esquive el límite.
  */
  const ceiling = await scopeCeiling(user);
  if (ceiling) {
    /*
      Un recurso que se ubica por tribu y no por squad —el catálogo de
      plantillas, un pedido dirigido a una tribu— alcanza si el techo contiene
      alguno de los squads de esa tribu.

      Va aparte de `squadOfTarget` porque esa función devuelve **un** squad, y
      una tribu son varios: `Platforms` contiene tres. Hasta acá el parámetro
      `tribe` se aceptaba y no se evaluaba, así que el triage de un pedido de
      otra tribu pasaba el techo sin que nadie lo notara.
    */
    if (opts.tribe) {
      const { squadIdsOfTribe } = await import("@/lib/scope");
      const squadsOfTribe = await squadIdsOfTribe(opts.tribe);
      if (!squadsOfTribe.some((id) => ceiling.includes(id))) {
        throw new NotFoundError("The resource does not exist.");
      }
    }

    const target = await squadOfTarget(opts);
    if (target !== undefined && (target === null || !ceiling.includes(target))) {
      /*
        Inexistente y no prohibido, que es la regla que ya rige para las
        lecturas: decir "existe pero no podés verlo" confirma que ese
        identificador corresponde a algo, y eso ya es información. Que leer y
        escribir contesten lo mismo es justamente lo que este techo vino a
        arreglar, así que también tienen que contestarlo igual.
      */
      throw new NotFoundError("The resource does not exist.");
    }
  }

  if (!can(action, { globalRole: user.role })) {
    throw new AuthorizationError();
  }
}


export function assertGlobalRole(
  user: CurrentUser,
  ...roles: GlobalRoleName[]
): void {
  if (!roles.includes(user.role)) throw new AuthorizationError();
}
