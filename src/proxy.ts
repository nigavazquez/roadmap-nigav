/**
 * Proxy de Next.js 16 (antes "middleware"). Protege las rutas de la aplicación:
 * si no hay sesión, Auth.js redirige a /login (según pages.signIn y el callback
 * `authorized` de authConfig). La autorización fina por rol se valida además en
 * el servidor (server actions y componentes), no solo aquí.
 */
export { auth as proxy } from "@/lib/auth/edge";

export const config = {
  matcher: [
    /*
      Todo excepto: rutas de Auth.js, /login, assets de Next y archivos estáticos.

      Dos exenciones no son estáticas y hay que mirarlas con cuidado si se toca
      esta lista:

      · `api/mcp` no se autentica con la sesión del navegador sino con una
        credencial en la cabecera, así que el guardián de sesión la rechazaría
        antes de que pueda verificarla. **La ruta hace su propia verificación**
        y sin credencial válida no responde nada, ni siquiera qué herramientas
        existen.

      · `api/health` la pide el `healthcheck` del contenedor, que no tiene
        sesión. Con el guardián puesto contestaría una redirección al login sin
        haber tocado la base, o sea que diría "está viva" justo cuando no lo
        está. **No devuelve nada de adentro**: sólo si está o no está.
    */
    "/((?!api/auth|api/mcp|api/health|login|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
