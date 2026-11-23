import "server-only";
import { prisma } from "@/lib/prisma";

/** Credenciales de una persona. Nunca devuelve el hash. */
export async function listCredentials(userId: string) {
  return prisma.mcpCredential.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, label: true, hint: true, lastUsedAt: true, createdAt: true },
  });
}

/** Todas, para la pantalla de administración. */
export async function listAllCredentials() {
  return prisma.mcpCredential.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      hint: true,
      lastUsedAt: true,
      createdAt: true,
      user: { select: { id: true, email: true, name: true } },
    },
  });
}
