import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { ValidationError } from "@/lib/errors";
import { decryptToken, encryptToken, isChatEnabled } from "@/modules/google-chat/crypto";
import * as google from "./client";
import type { GmailMessage } from "./client";
import { MAX_RECIPIENTS, addressesIn, buildRaw, isEmail, replySubject } from "./mime";

/**
 * Conexión de una persona a Gmail (capacidad `gmail-source`).
 *
 * Lo único que se guarda es el permiso de Google, cifrado. Los correos se leen
 * en el momento y se devuelven; los borradores quedan en el Gmail de la persona.
 * Ni el texto de un correo ni el de un borrador quedan en Roadmap IT.
 */

export type GmailStatus = "disabled" | "not_connected" | "reconnect_needed" | "connected";

/** La cuenta de Google conectada no es la de la persona en Roadmap IT. */
export class WrongAccountError extends ValidationError {
  constructor(expected: string) {
    super(`Connect Gmail with your Roadmap IT account (${expected}). Nothing was saved.`);
    this.name = "WrongAccountError";
  }
}

const ENTITY = "GmailConnection";

/** El contexto de cifrado que ata el permiso a Gmail, además de a la persona. */
const CONTEXT = { source: "gmail" };

/** Ventana por defecto: la misma que usan `/drift` y Chat. */
export const DEFAULT_DAYS = 14;
/** El máximo, reexportado para que la tool lo tome de acá y no lo repita. */
export const MAX_DAYS = google.MAX_DAYS;
const DEFAULT_MAX = 20;
const MAX_RESULTS = 50;

/**
 * Gmail está habilitado si existe la llave de cifrado y además se lo encendió a
 * propósito. Lo segundo permite desplegar antes de configurar Google: sin la
 * API, los scopes y el redirect, conectar fallaría en la pantalla de Google.
 */
export function isGmailEnabled(): boolean {
  return isChatEnabled() && process.env.ROADMAP_GMAIL_ENABLED === "true";
}

/** La conexión, sólo si su dueño sigue activo. La baja la borra con un trigger. */
async function liveConnection(userId: string) {
  const owner = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true, email: true },
  });
  if (!owner) return null;
  const conn = await prisma.gmailConnection.findUnique({ where: { userId } });
  return conn ? { ...conn, ownerEmail: owner.email } : null;
}

export interface GmailConnectionView {
  status: GmailStatus;
  connectedAt: Date | null;
  lastUsedAt: Date | null;
}

export async function getConnection(userId: string): Promise<GmailConnectionView> {
  if (!isGmailEnabled()) return { status: "disabled", connectedAt: null, lastUsedAt: null };
  const conn = await liveConnection(userId);
  return {
    status: !conn ? "not_connected" : conn.revokedAt ? "reconnect_needed" : "connected",
    connectedAt: conn?.connectedAt ?? null,
    lastUsedAt: conn?.lastUsedAt ?? null,
  };
}

/** Corre `fn` con un token de acceso de la persona; si Google lo rechaza, la conexión queda caída. */
async function withAccess<T>(
  userId: string,
  fn: (token: string, ownerEmail: string) => Promise<T>
): Promise<T> {
  if (!isGmailEnabled()) throw new ValidationError("Gmail is not enabled on this instance.");
  const conn = await liveConnection(userId);
  if (!conn) throw new ValidationError("Gmail is not connected. Connect it in Roadmap IT → Settings → Gmail.");
  if (conn.revokedAt) throw new google.GmailAccessRevokedError();
  try {
    const refresh = await decryptToken(userId, conn.encryptedRefreshToken, CONTEXT);
    const out = await fn(await google.accessToken(refresh), conn.ownerEmail);
    void prisma.gmailConnection
      .update({ where: { userId }, data: { lastUsedAt: new Date() } })
      .catch(() => {});
    return out;
  } catch (error) {
    if (error instanceof google.GmailAccessRevokedError) {
      // `updateMany`: si la conexión se borró mientras tanto, no tapa el error original.
      await prisma.gmailConnection.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
    }
    throw error;
  }
}

/**
 * Guarda la conexión a partir del código del consentimiento, sólo si Google
 * concedió exactamente lectura y redacción. Si sobra o falta algo, el permiso se
 * revoca en el acto y no se guarda nada.
 */
export async function connect(userId: string, code: string, redirectUri: string): Promise<void> {
  if (!isGmailEnabled()) throw new ValidationError("Gmail is not enabled on this instance.");
  const owner = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true, email: true },
  });
  if (!owner) throw new ValidationError("Only an active person can connect Gmail.");

  const { refreshToken, grantedScopes } = await google.exchangeCode(code, redirectUri);
  const { extra, missing } = google.scopeProblems(grantedScopes);
  if (extra.length > 0 || missing.length > 0) {
    await google.revoke(refreshToken).catch(() => {});
    throw new ValidationError(
      extra.length > 0
        ? `Google granted more than reading and drafting (${extra.join(", ")}). Nothing was saved.`
        : "Both permissions are needed: reading mail and creating drafts. Nothing was saved."
    );
  }

  /*
    La cuenta tiene que ser la de la persona. `login_hint` sólo la sugiere: en la
    pantalla de Google se puede elegir otra, y Roadmap IT terminaría buscando y
    redactando en el correo de alguien más —o en una cuenta personal— a nombre
    de esta persona.
  */
  const connected = await google.profileEmail(await google.accessToken(refreshToken));
  if (connected !== owner.email.toLowerCase()) {
    await google.revoke(refreshToken).catch(() => {});
    throw new WrongAccountError(owner.email);
  }

  const encrypted = await encryptToken(userId, refreshToken, CONTEXT);
  const previous = await prisma.gmailConnection.findUnique({ where: { userId } });
  await prisma.gmailConnection.upsert({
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

/** Revoca el permiso en Google y borra la conexión. */
export async function disconnect(userId: string): Promise<void> {
  const conn = await prisma.gmailConnection.findUnique({ where: { userId } });
  if (conn) {
    // De mejor esfuerzo: si KMS o Google fallan, igual se borra la única copia.
    try {
      await google.revoke(await decryptToken(userId, conn.encryptedRefreshToken, CONTEXT));
    } catch {
      /* se borra igual */
    }
  }
  await prisma.gmailConnection.deleteMany({ where: { userId } });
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

export interface SearchResult {
  query: string;
  days: number;
  count: number;
  messages: GmailMessage[];
}

/**
 * Busca en el correo de la persona con los límites de Roadmap IT: consulta
 * obligatoria, ventana de hasta 90 días y sin promociones, social, spam,
 * papelera ni chats. Nada de lo leído se guarda.
 */
export async function search(
  userId: string,
  opts: { q: string; days?: number; max?: number }
): Promise<SearchResult> {
  const q = opts.q?.trim() ?? "";
  if (!q) {
    throw new ValidationError("A search query is required: Roadmap IT never reads the whole mailbox.");
  }
  const problem = google.queryProblem(q);
  if (problem) throw new ValidationError(problem);
  const days = opts.days ?? DEFAULT_DAYS;
  if (!Number.isInteger(days) || days < 1 || days > google.MAX_DAYS) {
    throw new ValidationError(`The window goes from 1 to ${google.MAX_DAYS} days.`);
  }
  const max = Math.min(Math.max(opts.max ?? DEFAULT_MAX, 1), MAX_RESULTS);
  const messages = await withAccess(userId, (token) => google.searchMessages(token, q, days, max));
  return { query: q, days, count: messages.length, messages };
}

function checkRecipients(to: string[], cc: string[]) {
  const all = [...to, ...cc];
  if (to.length === 0) throw new ValidationError("A draft needs at least one recipient.");
  if (all.length > MAX_RECIPIENTS) {
    throw new ValidationError(`A draft can have up to ${MAX_RECIPIENTS} recipients.`);
  }
  const bad = all.filter((a) => !isEmail(a));
  if (bad.length) throw new ValidationError(`Not valid email addresses: ${bad.join(", ")}.`);
}

async function auditDraft(userId: string, kind: "new" | "reply", recipients: string[]) {
  // Destinatarios sí; asunto y cuerpo no, que pueden ser tan sensibles como el correo.
  await logActivity({
    actorId: userId,
    action: "CREATE",
    entityType: ENTITY,
    entityId: userId,
    field: kind === "reply" ? "replyDraft" : "draft",
    newValue: recipients.join(", "),
  });
}

export interface DraftResult {
  draftId: string;
  link: string;
  to: string[];
  cc: string[];
  subject: string;
  sent: false;
}

/** Un borrador nuevo en el Gmail de la persona. No se envía. */
export async function createDraft(
  userId: string,
  input: { to: string[]; cc?: string[]; subject: string; body: string }
): Promise<DraftResult> {
  const to = input.to.map((a) => a.trim()).filter(Boolean);
  const cc = (input.cc ?? []).map((a) => a.trim()).filter(Boolean);
  checkRecipients(to, cc);
  const subject = input.subject.trim();
  const raw = buildRaw({ to, cc, subject, body: input.body });
  const out = await withAccess(userId, (token) => google.createDraft(token, raw));
  await auditDraft(userId, "new", [...to, ...cc]);
  return { ...out, to, cc, subject, sent: false };
}

/**
 * Una respuesta en borrador, en el hilo del mensaje respondido. Sólo sobre un
 * mensaje que la búsqueda acotada puede ver: responder es leer el mensaje, y no
 * puede ser la puerta a lo que la búsqueda no alcanza.
 */
export async function createReplyDraft(
  userId: string,
  input: { messageId: string; body: string; replyAll?: boolean }
): Promise<DraftResult> {
  const result = await withAccess(userId, async (token, ownerEmail) => {
    const meta = await google.getMessageMeta(token, input.messageId);
    if (!google.isReachable(meta)) {
      throw new ValidationError(
        `That message is outside what Roadmap IT can read (older than ${google.MAX_DAYS} days, or in spam, trash, promotions or social).`
      );
    }
    const h = meta.headers;
    const me = ownerEmail.toLowerCase();
    const to = addressesIn(h["reply-to"] || h.from).filter((a) => a !== me);
    // Responder a un mensaje propio: va a quien lo recibió.
    const recipients = to.length ? to : addressesIn(h.to).filter((a) => a !== me);
    const cc = input.replyAll
      ? [...new Set([...addressesIn(h.to), ...addressesIn(h.cc)])].filter(
          (a) => a !== me && !recipients.includes(a)
        )
      : [];
    checkRecipients(recipients, cc);
    const subject = replySubject(h.subject ?? "");
    const raw = buildRaw({
      to: recipients,
      cc,
      subject,
      body: input.body,
      inReplyTo: h["message-id"],
      references: h.references,
    });
    const draft = await google.createDraft(token, raw, meta.threadId);
    return { ...draft, to: recipients, cc, subject };
  });
  await auditDraft(userId, "reply", [...result.to, ...result.cc]);
  return { ...result, sent: false };
}
