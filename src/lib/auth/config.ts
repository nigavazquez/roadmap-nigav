import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import type { GlobalRoleName } from "@/config/enums";

/**
 * Dominio de correo permitido para iniciar sesión, de `ALLOWED_EMAIL_DOMAIN`.
 *
 * No tiene valor por defecto: sin la variable nadie entra, porque ningún mail
 * termina en `@` a secas. Falla cerrado en vez de abrirle la puerta a un
 * dominio que nadie eligió.
 */
export const ALLOWED_DOMAIN =
  process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase() ?? "";

/** Id del proveedor de ingreso local. Sólo existe fuera de producción. */
export const DEV_LOGIN_PROVIDER_ID = "dev-login";

/**
 * Ingreso local eligiendo un usuario de la base, sin pasar por Google.
 *
 * Existe porque la app entra únicamente con OAuth de Google y en una máquina de
 * desarrollo no suele haber credenciales cargadas: sin esto no hay forma de
 * mirar ninguna pantalla que esté detrás del login.
 *
 * Pide **las dos** condiciones a la vez, y cada una alcanza para apagarlo:
 *
 *   · `NODE_ENV !== "production"`. La imagen de Docker corre la salida de
 *     `next build`, que es producción, así que ahí esto ya es `false` aunque
 *     alguien prenda la variable por error.
 *   · `ALLOW_DEV_LOGIN === "true"`, prendido a mano. No está en
 *     `.env.production.example` ni en ningún manifiesto de despliegue: para que
 *     aparezca en un servidor alguien tendría que escribirla ahí a propósito.
 *
 * Aun prendido no crea usuarios ni saltea el dominio permitido: sólo deja
 * entrar como alguien que ya está en la base y activo.
 */
export function isDevLoginEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_DEV_LOGIN === "true"
  );
}

/**
 * Configuración compartida de Auth.js (edge-safe): NO importa Prisma ni Node APIs,
 * por lo que puede usarse tanto en el proxy (edge) como en la instancia Node.
 * El adapter de Prisma se agrega únicamente en la instancia Node (ver ./index.ts).
 */
export const authConfig = {
  providers: [
    Google({
      // Sugerimos el dominio corporativo en la pantalla de Google (hd) y
      // forzamos elegir cuenta. La validación real está en el callback signIn.
      authorization: {
        params: {
          hd: ALLOWED_DOMAIN,
          prompt: "select_account",
        },
      },
      // Permite vincular el login de Google a un usuario que ya existe con el
      // mismo email (p. ej. uno pre-cargado por un admin desde /admin/users con
      // su rol y proyectos ya asignados). Es seguro en este contexto porque el
      // acceso está restringido a un único proveedor (Google) que verifica la
      // titularidad del email, y además al dominio corporativo permitido.
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
  },
  trustHost: true,
  callbacks: {
    /** Bloquea el acceso a cualquier email fuera del dominio permitido. */
    signIn({ profile, account }) {
      // El ingreso local no trae `profile` de OAuth: el email y el dominio los
      // valida el `authorize` del proveedor. Se vuelve a preguntar por la
      // guarda —y no sólo por el nombre del proveedor— para que tener este id
      // no alcance para entrar si la guarda está apagada.
      if (account?.provider === DEV_LOGIN_PROVIDER_ID) {
        return isDevLoginEnabled();
      }
      const email = profile?.email?.toLowerCase() ?? "";
      const emailVerified =
        (profile as { email_verified?: boolean } | undefined)?.email_verified ??
        true;
      return emailVerified && email.endsWith(`@${ALLOWED_DOMAIN}`);
    },
    /** Usado por el proxy para el gating básico de rutas (¿hay sesión?). */
    authorized({ auth }) {
      return Boolean(auth?.user);
    },
    /** Propaga id y rol al token JWT. `user` solo está presente al iniciar sesión. */
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: GlobalRoleName }).role ?? "DEVELOPER";
      }
      // Bootstrap/break-glass: emails listados en ADMIN_EMAILS son siempre ADMIN.
      // Útil para el primer administrador: con OAuth la cuenta nace DEVELOPER.
      const bootstrapAdmins = (process.env.ADMIN_EMAILS ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      const email = (token.email as string | undefined)?.toLowerCase();
      if (email && bootstrapAdmins.includes(email)) {
        token.role = "ADMIN";
      }
      return token;
    },
    /** Expone id y rol en la sesión del lado del servidor y cliente. */
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? session.user.id;
        session.user.role = (token.role as GlobalRoleName) ?? "DEVELOPER";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
