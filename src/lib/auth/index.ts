import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { authConfig } from "./config";
import { claimPlaceholder } from "./claim-placeholder";
import { devLoginProviders } from "./dev-login";

/**
 * Instancia principal de Auth.js (runtime Node) con el adapter de Prisma.
 * Persiste usuarios y cuentas en la base, mientras las sesiones son JWT
 * (edge-compatibles) para que el proxy funcione sin acceder a la DB.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // El ingreso local sólo se registra en la instancia Node: necesita la base
  // para resolver quién es la persona, y el proxy no la tiene. Fuera de
  // desarrollo la lista viene vacía y el proveedor no existe.
  providers: [...authConfig.providers, ...devLoginProviders()],
  // El PrismaAdapter espera el tipo PrismaClient; nuestro cliente extendido
  // (soft delete) es compatible en runtime para las operaciones del adapter.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapter: PrismaAdapter(prisma as any),
  events: {
    async signIn({ user, account }) {
      // `credentials` es el ingreso local; cualquier otro tipo es un proveedor
      // que verificó la titularidad del correo.
      if (!user.id || !account || account.type === "credentials") return;
      await claimPlaceholder(user.id);
    },
  },
});
