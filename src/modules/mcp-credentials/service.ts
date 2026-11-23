import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  SIGN_IN_SELECT,
  factsOf,
  hasSignedIn,
} from "@/lib/signed-in";

/** Prefijo visible, para que se reconozca de qué es si aparece en un log ajeno. */
const PREFIX = "roadmap_mcp_";
/** 32 bytes de entropía: sobra para un secreto que no lo elige una persona. */
const BYTES = 32;

/**
 * Hash del valor.
 *
 * SHA-256 y no un algoritmo lento como los de contraseñas: esto no es una
 * contraseña elegida por alguien, es un secreto aleatorio de 256 bits. Un
 * algoritmo lento protege contra fuerza bruta sobre un espacio chico y
 * adivinable; acá el espacio no se puede recorrer, y en cambio el costo se
 * pagaría en cada llamada al servidor.
 */
function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface GeneratedCredential {
  /** El valor en claro. Se muestra una vez y no queda guardado. */
  token: string;
  id: string;
  label: string;
  hint: string;
}

/** Cuántas credenciales activas se puede emitir una persona a sí misma. */
export const MAX_OWN_CREDENTIALS = 5;

export async function generateCredential(
  userId: string,
  label: string,
  actorId: string | null,
  opts: { own?: boolean } = {}
): Promise<GeneratedCredential> {
  const user = await prisma.user.findFirst({
    where: { id: userId },
    select: { id: true, email: true, isActive: true, ...SIGN_IN_SELECT },
  });
  if (!user) throw new NotFoundError("The person does not exist.");
  // Las mismas condiciones que exige la verificación de identidad: no tiene
  // sentido emitir una credencial que va a ser rechazada en la primera llamada.
  if (!user.isActive) throw new ValidationError("The person is inactive.");
  if (!hasSignedIn(factsOf(user))) {
    throw new ValidationError(
      "The person has never signed in: a credential cannot be issued."
    );
  }

  // Sólo para la emisión propia: el administrador puede emitir más si hace falta.
  if (opts.own) {
    const activas = await prisma.mcpCredential.count({ where: { userId } });
    if (activas >= MAX_OWN_CREDENTIALS) {
      throw new ValidationError(
        `You already have ${MAX_OWN_CREDENTIALS} credentials. Revoke one you no longer use.`
      );
    }
  }

  const token = PREFIX + randomBytes(BYTES).toString("base64url");
  const created = await prisma.mcpCredential.create({
    data: {
      userId,
      label,
      tokenHash: hash(token),
      hint: token.slice(-6),
    },
    select: { id: true, label: true, hint: true },
  });

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "McpCredential",
    entityId: created.id,
    newValue: `${label} (…${created.hint}) for ${user.email}`,
  });

  return { token, ...created };
}

/**
 * Resuelve el correo de quien presenta una credencial, o `null`.
 *
 * Devuelve `null` en todos los casos de fallo —no existe, la persona está
 * inactiva, es un registro sin reclamar— sin distinguirlos: para quien llama, la
 * diferencia entre "esta credencial no existe" y "existe pero la persona está de
 * baja" no cambia nada y sí informa.
 */
export async function resolveCredential(
  presented: string | null | undefined
): Promise<{ email: string } | null> {
  if (!presented) return null;
  const value = presented.trim();
  if (!value.startsWith(PREFIX)) return null;

  const row = await prisma.mcpCredential.findFirst({
    where: { tokenHash: hash(value) },
    select: {
      id: true,
      tokenHash: true,
      user: { select: { email: true, isActive: true, ...SIGN_IN_SELECT } },
    },
  });
  if (!row) return null;

  // La búsqueda es por hash, así que la comparación ya la hizo la base. Esta
  // segunda comparación en tiempo constante existe para que el camino no
  // dependa de cómo compare el motor.
  const a = Buffer.from(row.tokenHash);
  const b = Buffer.from(hash(value));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  if (!row.user.isActive || !hasSignedIn(factsOf(row.user))) return null;

  // Sin await: registrar el uso no debe demorar la respuesta ni hacerla fallar.
  void prisma.mcpCredential
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  return { email: row.user.email };
}

/**
 * Revoca una credencial. Con `ownerId`, sólo si es de esa persona: una ajena
 * responde igual que una inexistente, para no confirmar de quién es un id.
 */
export async function revokeCredential(
  id: string,
  actorId: string | null,
  ownerId?: string
) {
  const before = await prisma.mcpCredential.findFirst({
    where: { id, ...(ownerId ? { userId: ownerId } : {}) },
    select: { id: true, label: true, hint: true, user: { select: { email: true } } },
  });
  if (!before) throw new NotFoundError("The credential does not exist.");

  // Borrado real: una credencial revocada que siguiera existiendo y validando
  // sería lo peor posible.
  await prisma.mcpCredential.delete({ where: { id } });

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "McpCredential",
    entityId: id,
    oldValue: `${before.label} (…${before.hint}) of ${before.user.email}`,
  });
}
