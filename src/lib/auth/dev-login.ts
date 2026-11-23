import "server-only";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { prisma } from "@/lib/prisma";
import { effectiveRole } from "@/lib/rbac/authorize";
import {
  ALLOWED_DOMAIN,
  DEV_LOGIN_PROVIDER_ID,
  isDevLoginEnabled,
} from "./config";

/**
 * Proveedor de ingreso local: se elige un usuario que ya existe y se entra
 * como esa persona, sin Google.
 *
 * Devuelve una lista vacía cuando la guarda está apagada, así que fuera de
 * desarrollo el proveedor **no se registra**: el endpoint de Auth.js ni
 * siquiera lo conoce, y un POST con este id responde que no existe.
 *
 * No hay contraseña a propósito. Poner una daría la impresión de que esto es un
 * mecanismo de acceso, y no lo es: es un atajo de desarrollo que se apaga solo
 * en producción. Lo que sí valida es que la persona exista, esté activa y sea
 * del dominio permitido, para que el atajo no sirva para inventar identidades
 * ni para saltear la regla de dominio.
 *
 * El rol sale de la base, pasado por `effectiveRole`, que es el mismo camino
 * que usa el ingreso normal: entrar por acá no da permisos que la persona no
 * tenga.
 */
export function devLoginProviders(): Provider[] {
  if (!isDevLoginEnabled()) return [];

  return [
    Credentials({
      id: DEV_LOGIN_PROVIDER_ID,
      name: "Local sign-in (development)",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(credentials) {
        // La guarda se vuelve a mirar acá y no sólo al construir la lista: el
        // proceso puede haber quedado levantado desde antes de apagarla.
        if (!isDevLoginEnabled()) return null;

        const email = String(credentials?.email ?? "").trim().toLowerCase();
        if (!email.endsWith(`@${ALLOWED_DOMAIN}`)) return null;

        const user = await prisma.user.findFirst({
          where: { email, isActive: true },
          select: { id: true, email: true, name: true, role: true },
        });
        if (!user) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: effectiveRole(user.email, user.role),
        };
      },
    }),
  ];
}

/** Usuarios que se pueden elegir en el ingreso local. Vacío si está apagado. */
export async function listDevLoginUsers() {
  if (!isDevLoginEnabled()) return [];
  return prisma.user.findMany({
    where: { isActive: true, email: { endsWith: `@${ALLOWED_DOMAIN}` } },
    orderBy: [{ role: "asc" }, { name: "asc" }, { email: "asc" }],
    select: { email: true, name: true, role: true },
  });
}
