import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { ValidationError } from "@/lib/errors";
import { decryptToken, encryptToken, isChatEnabled } from "./crypto";
import * as google from "./client";
import type { ChatMessage, ChatSpace } from "./client";

/**
 * Conexión de una persona a Google Chat (capacidad `chat-source`).
 *
 * Lo que se guarda es el permiso de Google, cifrado, y los espacios elegidos.
 * Los mensajes se leen en el momento, se filtran y se devuelven: no quedan en
 * Roadmap IT, ni en la base ni en la auditoría.
 */

export type ChatStatus = "disabled" | "not_connected" | "reconnect_needed" | "connected";

const ENTITY = "GoogleChatConnection";

/** Ventana por defecto: la misma que usa `/drift` para el correo. */
export const DEFAULT_SINCE_DAYS = 14;
/** Cuántos mensajes se recorren como máximo antes de filtrar por claves. */
const SCAN_LIMIT = 1000;

/**
 * La conexión, sólo si su dueño sigue siendo alguien que puede leer.
 *
 * La baja borra la conexión con un trigger de la base; esto es la segunda capa.
 * Si por cualquier razón quedara una fila de alguien inactivo o eliminado, acá
 * no sirve para nada.
 */
async function liveConnection(userId: string) {
  const owner = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!owner) return null;
  return prisma.googleChatConnection.findUnique({ where: { userId } });
}

export interface ChatConnectionView {
  status: ChatStatus;
  connectedAt: Date | null;
  lastUsedAt: Date | null;
  spaces: { spaceName: string; displayName: string; spaceType: string }[];
}

export async function getConnection(userId: string): Promise<ChatConnectionView> {
  if (!isChatEnabled()) {
    return { status: "disabled", connectedAt: null, lastUsedAt: null, spaces: [] };
  }
  const conn = await liveConnection(userId);
  const spaces = conn
    ? await prisma.chatSpaceSelection.findMany({
        where: { userId },
        select: { spaceName: true, displayName: true, spaceType: true },
        orderBy: { displayName: "asc" },
      })
    : [];
  return {
    status: !conn ? "not_connected" : conn.revokedAt ? "reconnect_needed" : "connected",
    connectedAt: conn?.connectedAt ?? null,
    lastUsedAt: conn?.lastUsedAt ?? null,
    spaces,
  };
}

/**
 * Corre `fn` con un token de acceso de la persona.
 *
 * Si Google ya no acepta el permiso, la conexión queda caída (`revokedAt`) y el
 * error sube tal cual, que dice cómo volver a conectar.
 */
async function withAccess<T>(userId: string, fn: (token: string) => Promise<T>): Promise<T> {
  const conn = await liveConnection(userId);
  if (!conn) throw new ValidationError("Google Chat is not connected. Connect it in Settings.");
  if (conn.revokedAt) throw new google.ChatAccessRevokedError();
  try {
    const refresh = await decryptToken(userId, conn.encryptedRefreshToken);
    return await fn(await google.accessToken(refresh));
  } catch (error) {
    if (error instanceof google.ChatAccessRevokedError) {
      await prisma.googleChatConnection.update({
        where: { userId },
        data: { revokedAt: new Date() },
      });
    }
    throw error;
  }
}

/**
 * Guarda la conexión a partir del código que devolvió el consentimiento.
 *
 * Sólo si Google concedió exactamente los permisos de lectura: si concedió algo
 * más, el permiso se revoca en el acto y no se guarda nada. Volver a conectar
 * con la conexión caída conserva los espacios elegidos.
 */
export async function connect(
  userId: string,
  code: string,
  redirectUri: string
): Promise<void> {
  if (!isChatEnabled()) throw new ValidationError("Google Chat is not enabled on this instance.");
  const owner = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!owner) throw new ValidationError("Only an active person can connect Google Chat.");

  const { refreshToken, grantedScopes } = await google.exchangeCode(code, redirectUri);
  const extra = google.unexpectedScopes(grantedScopes);
  if (extra.length > 0 || grantedScopes.length === 0) {
    await google.revoke(refreshToken).catch(() => {});
    throw new ValidationError(
      `Google granted permissions beyond read-only (${extra.join(", ") || "none reported"}). Nothing was saved.`
    );
  }

  const encrypted = await encryptToken(userId, refreshToken);
  const previous = await prisma.googleChatConnection.findUnique({ where: { userId } });
  await prisma.googleChatConnection.upsert({
    where: { userId },
    create: { userId, encryptedRefreshToken: encrypted, grantedScopes },
    update: {
      encryptedRefreshToken: encrypted,
      grantedScopes,
      connectedAt: new Date(),
      revokedAt: null,
    },
  });

  await logActivity({
    actorId: userId,
    action: previous ? "UPDATE" : "CREATE",
    entityType: ENTITY,
    entityId: userId,
    newValue: previous ? "reconnected" : "connected",
  });
}

/** Revoca el permiso en Google y borra la conexión y los espacios elegidos. */
export async function disconnect(userId: string): Promise<void> {
  const conn = await prisma.googleChatConnection.findUnique({ where: { userId } });
  if (conn) {
    // La revocación es de mejor esfuerzo: si KMS o Google fallan, igual se borra
    // la única copia, que es lo que deja el permiso inutilizable.
    try {
      await google.revoke(await decryptToken(userId, conn.encryptedRefreshToken));
    } catch {
      /* se borra igual */
    }
  }
  await prisma.$transaction([
    prisma.googleChatConnection.deleteMany({ where: { userId } }),
    prisma.chatSpaceSelection.deleteMany({ where: { userId } }),
  ]);
  if (conn) {
    await logActivity({
      actorId: userId,
      action: "DELETE",
      entityType: ENTITY,
      entityId: userId,
      newValue: "disconnected",
    });
  }
}

/**
 * Los espacios que la persona puede elegir, pedidos a Google en el momento.
 *
 * A los chats grupales se les suman los nombres de sus personas, que es lo que
 * permite buscarlos: Google no les da nombre. Si pedir los miembros de uno
 * falla, ese chat queda sin nombres y la lista se muestra igual.
 */
export async function availableSpaces(userId: string): Promise<ChatSpace[]> {
  return withAccess(userId, async (token) => {
    const spaces = await google.listSpaces(token);
    return Promise.all(
      spaces.map(async (s) => {
        if (s.spaceType !== "GROUP_CHAT") return s;
        const members = await google.listMemberNames(token, s.name).catch(() => []);
        const unnamed = !s.displayName || s.displayName === s.name;
        return {
          ...s,
          members,
          displayName: unnamed && members.length ? members.join(", ") : s.displayName,
        };
      })
    );
  });
}

/**
 * Reemplaza los espacios elegidos. Sólo acepta espacios que Google devuelve para
 * esa persona: no se puede elegir un espacio del que no se es miembro.
 */
export async function setSpaces(userId: string, spaceNames: string[]): Promise<void> {
  const available = await availableSpaces(userId);
  const byName = new Map(available.map((s) => [s.name, s]));
  const unknown = spaceNames.filter((n) => !byName.has(n));
  if (unknown.length > 0) {
    throw new ValidationError(`You are not a member of: ${unknown.join(", ")}.`);
  }
  const chosen = [...new Set(spaceNames)].map((n) => byName.get(n)!);

  await prisma.$transaction([
    prisma.chatSpaceSelection.deleteMany({ where: { userId } }),
    prisma.chatSpaceSelection.createMany({
      data: chosen.map((s) => ({
        userId,
        spaceName: s.name,
        displayName: s.displayName,
        spaceType: s.spaceType,
      })),
    }),
  ]);

  await logActivity({
    actorId: userId,
    action: "UPDATE",
    entityType: ENTITY,
    entityId: userId,
    field: "spaces",
    newValue: chosen.length ? chosen.map((s) => s.displayName).join(", ") : "(none)",
  });
}

/** Palabras clave: sin distinguir mayúsculas ni tildes. */
function normalize(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function matchesAnyKey(text: string, keys: string[]): boolean {
  if (keys.length === 0) return true;
  const t = normalize(text);
  return keys.some((k) => k.trim() && t.includes(normalize(k.trim())));
}

export interface ReadResult {
  space: string;
  displayName: string;
  count: number;
  messages: ChatMessage[];
}

/**
 * Mensajes recientes de un espacio elegido, filtrados por claves.
 *
 * Chat no tiene búsqueda, así que se recorre la ventana por fecha y se filtra
 * acá: sin eso, catorce días de un espacio activo irían enteros al asistente.
 * No se guarda nada del texto; sólo se actualiza el último uso.
 */
export async function readMessages(
  userId: string,
  space: string,
  opts: { sinceDays?: number; keys?: string[]; limit?: number } = {}
): Promise<ReadResult> {
  const selection = await prisma.chatSpaceSelection.findUnique({
    where: { userId_spaceName: { userId, spaceName: space } },
  });
  if (!selection) {
    throw new ValidationError(
      `The space ${space} is not among the ones you chose. Choose it in Roadmap IT → Settings → Google Chat.`
    );
  }
  const sinceDays = opts.sinceDays ?? DEFAULT_SINCE_DAYS;
  const limit = opts.limit ?? 200;
  const keys = opts.keys ?? [];
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

  const scanned = await withAccess(userId, (token) =>
    google.listMessages(token, space, since, keys.length ? SCAN_LIMIT : limit)
  );
  const messages = scanned.filter((m) => matchesAnyKey(m.text, keys)).slice(0, limit);

  void prisma.googleChatConnection
    .update({ where: { userId }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  return { space, displayName: selection.displayName, count: messages.length, messages };
}
