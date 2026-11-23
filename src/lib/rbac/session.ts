import "server-only";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AuthenticationError } from "@/lib/errors";
import type { Action } from "./permissions";
import {
  assertCan,
  effectiveRole,
  type CurrentUser,
} from "./authorize";

// Se re-exportan para no romper los imports existentes: `session` sigue siendo
// la puerta de entrada natural desde una Server Action.
export * from "./authorize";

/**
 * Devuelve el usuario autenticado o null. Lee el estado actual desde la base
 * (rol fresco + bloqueo de inactivos) y aplica el override de ADMIN_EMAILS.
 * Cacheado por request con React `cache` para evitar lecturas repetidas.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, image: true, role: true, isActive: true },
  });
  if (!dbUser || !dbUser.isActive) return null;

  const role = effectiveRole(dbUser.email, dbUser.role);

  return {
    id: session.user.id,
    name: dbUser.name,
    email: dbUser.email,
    image: dbUser.image,
    role,
  };
});

/** Exige sesión; lanza AuthenticationError si no hay usuario. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthenticationError();
  return user;
}

/**
 * Guardia principal de autorización del lado del servidor.
 * Exige sesión, resuelve el rol y valida la acción. Devuelve el usuario.
 */
export async function authorize(
  action: Action,
  opts: {
    projectId?: string;
    roadmapId?: string;
    squadId?: string;
    tribe?: string;
    isOwnResource?: boolean;
  } = {}
): Promise<CurrentUser> {
  const user = await requireUser();
  await assertCan(user, action, opts);
  return user;
}

