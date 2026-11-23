import { prisma } from "@/lib/prisma";
import { effectiveRole, type CurrentUser } from "@/lib/rbac/authorize";
import { SIGN_IN_SELECT, factsOf, hasSignedIn } from "@/lib/signed-in";
import { currentIdentity } from "./identity";

/**
 * Actor del servidor MCP.
 *
 * La identidad viene de dos lados y siempre se resuelve contra la base en cada
 * llamada:
 *
 *  - **Por red:** del contexto de la petición, que la abrió quien ya verificó la
 *    credencial. Es el camino que permite que muchas personas usen el mismo
 *    proceso sin pisarse.
 *  - **En local:** de `ROADMAP_MCP_USER`. Se conserva porque en las máquinas de
 *    desarrollo no hay credenciales del proveedor de identidad, y exigir sesión
 *    para desarrollar no tendría sentido.
 *
 * Los dos terminan en la misma verificación: la persona existe, está activa y no
 * es un registro que nadie reclamó. Que un cambio de rol o una baja tengan efecto
 * sin reiniciar sale de resolver en cada llamada, no de cómo llegó la identidad.
 */
export async function resolveActor(): Promise<{
  actor: CurrentUser;
  /** Squads visibles. `null` = sin límite. Plural porque la unidad es la tribu. */
  squadIds: string[] | null;
  /** La tribu de quien opera, para poder informarla. */
  tribe: string | null;
}> {
  const identity = currentIdentity();
  // El contexto de la petición manda sobre la variable: si no lo hiciera,
  // cualquiera podría declararse otra persona seteando el entorno del proceso.
  const email = (identity?.email ?? process.env.ROADMAP_MCP_USER ?? "")
    .trim()
    .toLowerCase();
  if (!email) {
    throw new Error(
      "No hay identidad para esta llamada: por red la aporta la credencial, y en local ROADMAP_MCP_USER."
    );
  }

  const row = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      isActive: true,
      ...SIGN_IN_SELECT,
      squadId: true,
    },
  });

  if (!row) throw new Error(`No user ${email}.`);
  if (!row.isActive) throw new Error(`User ${email} is inactive.`);
  // Quien nunca inició sesión no es una persona que pueda operar, y dejarlo
  // pasar mezclaría auditoría real con identidades que nadie reclamó. Que la
  // marca sola no alcance para decidirlo está explicado en `@/lib/signed-in`.
  if (!hasSignedIn(factsOf(row))) {
    throw new Error(
      `${email} es un usuario placeholder del import: todavía no inició sesión en la app.`
    );
  }

  const role = effectiveRole(row.email, row.role);
  return {
    actor: {
      id: row.id,
      name: row.name,
      email: row.email,
      image: row.image,
      role,
    },
    ...(await resolveReadScope(row.squadId, role)),
  };
}

/**
 * Alcance de lectura: qué squads ve quien opera.
 *
 * Sale del **squad** de la persona, y de él se derivan sus tribus: dos squads
 * pueden compartir tribu y separarlos acotaría de más. La derivación no se hace
 * acá sino en `scopeFor` (`src/lib/scope.ts`), el mismo resolver que usa la
 * aplicación, para que la misma persona no vea cosas distintas según por dónde
 * pregunte.
 *
 * Quien no tiene squad **no ve nada**. Antes la ausencia significaba lo
 * contrario —sin límite—: el permiso más amplio se otorgaba por no completar un
 * campo. Hoy ver todo es del rol de administración, que es una decisión.
 *
 * `ROADMAP_MCP_SQUAD` sigue existiendo para el modo local, pero sólo puede
 * **acotar** dentro de lo permitido: si nombra un squad fuera del alcance, se
 * rechaza. Antes podía ampliar, que era una forma de saltarse el límite
 * escribiendo una variable de entorno.
 */
async function resolveReadScope(
  squadId: string | null,
  role: string
): Promise<{ squadIds: string[] | null; tribe: string | null }> {
  const { scopeFor } = await import("@/lib/scope");
  const scope = await scopeFor({ squadId, role });
  const permitidos = scope.squadIds;

  const declared = (
    currentIdentity()?.squad ??
    process.env.ROADMAP_MCP_SQUAD ??
    ""
  ).trim();
  if (!declared) return { squadIds: permitidos, tribe: scope.tribe };

  const squad = await prisma.squad.findFirst({
    where: {
      isActive: true,
      OR: [{ id: declared }, { name: { equals: declared, mode: "insensitive" } }],
    },
    select: { id: true },
  });
  if (!squad) throw new Error(`No existe el squad "${declared}".`);
  if (permitidos && !permitidos.includes(squad.id)) {
    throw new Error(
      `El squad "${declared}" está fuera de tu alcance: sólo se puede acotar, no ampliar.`
    );
  }
  return { squadIds: [squad.id], tribe: scope.tribe };
}

/**
 * Corta el envío de mails salvo que se pida explícitamente.
 *
 * Los services notifican de verdad: crear o asignar una tarea manda mail si
 * `RESEND_API_KEY` está seteado. Un agente iterando sobre 20 tareas inundaría
 * las casillas del equipo, así que acá el default es al revés que en la app.
 * Las notificaciones in-app se siguen creando: lo que se apaga es el correo.
 */
export function silenceEmailsUnlessAsked(): boolean {
  if (process.env.ROADMAP_MCP_EMAILS === "true") return false;
  delete process.env.RESEND_API_KEY;
  return true;
}

/**
 * Si esta llamada puede mandar correos.
 *
 * Se pregunta por llamada y no una vez al arrancar: con un proceso compartido,
 * borrar la clave del entorno haría que la elección de una persona cambiara el
 * comportamiento de todas. El valor por omisión no cambia — sin correo, salvo que
 * se pida.
 */
export function emailsAllowedForCall(): boolean {
  const identity = currentIdentity();
  if (identity) return identity.emails === true;
  return process.env.ROADMAP_MCP_EMAILS === "true";
}
