import "server-only";
import { getCurrentUser, type CurrentUser } from "@/lib/rbac/session";
import { checkRate } from "@/lib/rate-limit";

/**
 * La puerta común de las cinco rutas de descarga.
 *
 * Cada descarga barre tablas enteras —los datasets no paginan, porque un
 * archivo a medias es peor que uno que tarda— así que una pestaña recargando en
 * un bucle alcanza para dejar sin aire a quien está navegando. El servidor MCP
 * ya se cuidaba de esto; las descargas no.
 *
 * El presupuesto es por persona y va con prefijo propio: gastar descargas no
 * consume las llamadas del asistente ni al revés.
 */

/**
 * Doce por minuto. Nadie exporta doce archivos en un minuto a mano; un bucle
 * llega en segundos. Como en el MCP, el objetivo no es la precisión sino que
 * repetir no tumbe la instancia.
 */
const CONFIG = { max: 12, windowMs: 60_000 };

/**
 * Devuelve la persona, o la respuesta con la que hay que cortar.
 *
 * Se usa así, para que el caso de corte no se pueda olvidar:
 *
 *     const guard = await guardExport();
 *     if (!guard.ok) return guard.response;
 */
export async function guardExport(): Promise<
  { ok: true; user: CurrentUser } | { ok: false; response: Response }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, response: new Response("Unauthorized", { status: 401 }) };
  }

  const verdict = checkRate(`export:${user.id}`, CONFIG);
  if (!verdict.allowed) {
    return {
      ok: false,
      response: new Response(
        "Too many downloads in a row. Try again in a minute.",
        {
          status: 429,
          headers: { "Retry-After": String(verdict.retryAfterSeconds ?? 60) },
        }
      ),
    };
  }

  return { ok: true, user };
}
