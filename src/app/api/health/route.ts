import { prisma } from "@/lib/prisma";

/**
 * Señal de vida para el `healthcheck` del contenedor.
 *
 * Toca la base a propósito. Que el proceso conteste no alcanza: el modo en que
 * esta app se rompe es quedarse sin base —el contenedor de Postgres reiniciando,
 * el pool agotado— y ahí Next sigue respondiendo el HTML mientras cada pantalla
 * tira error. Un chequeo que sólo mire que el puerto atiende diría que está
 * todo bien.
 *
 * No dice nada de adentro: ni versión, ni el error, ni cuánto tardó. Es la
 * única ruta de la app que se puede pedir sin sesión, así que lo único que
 * devuelve es si está o no está.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
