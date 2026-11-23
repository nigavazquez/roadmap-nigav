import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";

/**
 * Deja de tratar como "todavía no inició sesión" a quien acaba de iniciar
 * sesión.
 *
 * `User.isPlaceholder` lo prende el importador de ADO para la gente que hay que
 * poder asignar antes de que tenga cuenta, y su definición es exactamente "no
 * entró nunca". Nadie lo apagaba. Auth.js vincula la cuenta de Google al
 * usuario que ya existe con ese correo
 * (`allowDangerousEmailAccountLinking`) y con eso la persona entra y usa la
 * app, pero la marca quedaba prendida para siempre, así que la app seguía
 * afirmando de alguien que estaba trabajando adentro que nunca había entrado.
 * Lo que se le negaba con esa marca vieja: emitir una credencial MCP, usar una
 * ya emitida, operar el servidor MCP y aparecer entre las personas
 * mencionables.
 *
 * Va en el evento `signIn` y no en `linkAccount` —que es el momento exacto en
 * que se reclama el registro— porque `linkAccount` ocurre una sola vez, cuando
 * se crea la fila de `Account`: quien ya había entrado antes de este arreglo no
 * volvería a dispararlo nunca. En `signIn` la marca se corrige sola en el
 * próximo ingreso de cada uno.
 *
 * El ingreso local de desarrollo queda afuera: deja entrar como cualquiera que
 * esté en la base, incluido un placeholder, y eso no es que la persona haya
 * reclamado su cuenta.
 *
 * La condición viaja en el `where` en lugar de mirarse antes: así el caso
 * normal —una marca que ya está apagada— no escribe nada y no hay una lectura
 * extra en cada ingreso. Que el `updateMany` diga cuántas filas tocó es lo que
 * decide si hubo transición que auditar.
 */
export async function claimPlaceholder(userId: string): Promise<void> {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, isPlaceholder: true },
    data: { isPlaceholder: false },
  });
  if (count === 0) return;

  // La transición la hace la propia persona al entrar, así que el actor es ella.
  await logActivity({
    actorId: userId,
    action: "UPDATE",
    entityType: "User",
    entityId: userId,
    field: "isPlaceholder",
    oldValue: "true",
    newValue: "false",
  });
}
