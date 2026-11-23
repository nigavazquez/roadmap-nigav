import NextAuth from "next-auth";
import { authConfig } from "./config";

/**
 * Instancia de Auth.js "edge-safe" (sin adapter de Prisma) usada exclusivamente
 * por el proxy (src/proxy.ts) para proteger rutas en el runtime edge.
 */
export const { auth } = NextAuth(authConfig);
