import "server-only";
import * as oauth from "@/modules/google-chat/client";

/**
 * El único lugar de Roadmap IT que habla con Gmail.
 *
 * LEER Y PREPARAR BORRADORES, NADA MÁS. Contra la API de Gmail hay únicamente
 * GETs de mensajes y un POST a `drafts`. No hay código para enviar —ni un
 * mensaje ni un borrador—, ni para etiquetar, archivar o borrar, y un test falla
 * si aparece. `gmail.compose` técnicamente permite enviar: la garantía no es el
 * scope, es que el código de envío no existe.
 *
 * Lo de OAuth (canjear el permiso, pedir un token de acceso, revocar) es el
 * mismo flujo que Chat, contra `oauth2.googleapis.com`, y se reusa de ahí.
 */

/** Los únicos permisos que se piden y los únicos que se aceptan, los dos juntos. */
export const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
] as const;

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

/** El redirect registrado en el cliente OAuth para la vuelta del consentimiento. */
export const CALLBACK_PATH = "/api/integrations/gmail/callback";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

/** Ventana máxima de una búsqueda, en días. */
export const MAX_DAYS = 90;

/**
 * Lo que nunca se lee, se pida lo que se pida. Va como términos de búsqueda y,
 * para las respuestas, como etiquetas.
 */
const EXCLUDED_TERMS = "-in:spam -in:trash -in:chats -category:promotions -category:social";
const EXCLUDED_LABELS = new Set([
  "SPAM",
  "TRASH",
  "CHAT",
  "CATEGORY_PROMOTIONS",
  "CATEGORY_SOCIAL",
]);

/** Cuánto del cuerpo de cada correo vuelve: un hilo largo no puede tomar el contexto. */
const BODY_LIMIT = 4000;
/**
 * Cuánto HTML se procesa como máximo. Lo manda un tercero, y limpiarlo entero
 * antes de recortar le daba a un correo armado a propósito un costo sin techo.
 */
const HTML_LIMIT = 200_000;
/** Pedidos a Gmail en paralelo: 50 a la vez rozan la cuota por usuario. */
const CONCURRENCY = 10;

/** Google rechazó el permiso guardado: la persona tiene que volver a conectar. */
export class GmailAccessRevokedError extends Error {
  constructor() {
    super("Google no longer accepts this connection. Reconnect Gmail in Settings.");
    this.name = "GmailAccessRevokedError";
  }
}

export interface GmailMessage {
  id: string;
  threadId: string;
  date: string;
  from: string;
  to: string;
  cc: string;
  subject: string;
  snippet: string;
  body: string;
  link: string;
}

/** Lo que hace falta de un mensaje para decidir si se puede responder y cómo. */
export interface GmailMessageMeta {
  id: string;
  threadId: string;
  internalDate: number;
  labelIds: string[];
  headers: Record<string, string>;
}

/**
 * La URL del consentimiento. Mismas reglas que Chat: sin
 * `include_granted_scopes`, para que el token no herede los permisos del login
 * ni los de Chat, y con `prompt=consent` para que vuelva el permiso duradero.
 */
export function consentUrl(redirectUri: string, state: string, loginHint?: string): string {
  const clientId = process.env.AUTH_GOOGLE_ID;
  if (!clientId) throw new Error("The Google OAuth client is not configured.");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  if (loginHint) params.set("login_hint", loginHint);
  return `${AUTH_URL}?${params.toString()}`;
}

export const exchangeCode = oauth.exchangeCode;
export const revoke = oauth.revoke;

/**
 * Lo que está mal en lo que Google concedió: lo que sobra y lo que falta.
 *
 * Las dos cosas importan. Lo que sobra es un permiso que Roadmap IT no debe tener.
 * Lo que falta pasa cuando la persona destilda un permiso en la pantalla de
 * Google: sin lectura no hay búsqueda, sin redacción no hay borradores, y una
 * conexión a medias falla después de una forma más confusa que ahora.
 */
export function scopeProblems(granted: string[]): { extra: string[]; missing: string[] } {
  const allowed = new Set<string>(SCOPES);
  const got = new Set(granted);
  return {
    extra: granted.filter((s) => !allowed.has(s)).sort(),
    missing: SCOPES.filter((s) => !got.has(s)),
  };
}

/** Un token de acceso, que vive sólo en memoria. */
export async function accessToken(refreshToken: string): Promise<string> {
  try {
    return await oauth.accessToken(refreshToken);
  } catch (error) {
    if (error instanceof oauth.ChatAccessRevokedError) throw new GmailAccessRevokedError();
    throw error;
  }
}

/**
 * Por qué una consulta no se acepta, o `null` si se acepta.
 *
 * El paréntesis de `boundedQuery` sólo encierra la consulta si la consulta no
 * puede cerrarlo: un `x) OR` lo cerraría y dejaría los límites del lado de un
 * OR, y una comilla abierta los volvería parte de una frase. Lo que Gmail haga
 * con una consulta mal formada no está documentado, así que no se le manda.
 */
export function queryProblem(q: string): string | null {
  if (/[{}]/.test(q)) return "Braces { } are not allowed in the query; use OR instead.";
  if ((q.match(/"/g) ?? []).length % 2 !== 0) return "The query has an unclosed quote.";
  let depth = 0;
  // Los paréntesis entre comillas son texto, no agrupan.
  for (const ch of q.replace(/"[^"]*"/g, "")) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (depth < 0) return "The query closes a parenthesis it never opened.";
  }
  return depth === 0 ? null : "The query has an unclosed parenthesis.";
}

/**
 * La consulta de quien busca, con los límites de Roadmap IT alrededor.
 *
 * Va entre paréntesis porque Gmail une los términos con AND: así la consulta
 * sólo puede achicar el resultado, y ni un `OR in:spam` ni un `older_than` lo
 * amplían. Exige una consulta que `queryProblem` acepte; además, cada resultado
 * se vuelve a filtrar con `isReachable`, para que la garantía no dependa de
 * cómo Gmail interpreta la consulta.
 */
export function boundedQuery(q: string, days: number): string {
  const problem = queryProblem(q);
  if (problem) throw new Error(problem);
  return `(${q}) newer_than:${days}d ${EXCLUDED_TERMS}`;
}

/**
 * `true` si un mensaje cae dentro de lo que la búsqueda acotada puede ver: sin
 * etiquetas excluidas y dentro de la ventana (`days`, o el máximo de 90).
 */
export function isReachable(meta: GmailMessageMeta, now = Date.now(), days = MAX_DAYS): boolean {
  if (meta.labelIds.some((l) => EXCLUDED_LABELS.has(l))) return false;
  return now - meta.internalDate <= days * 24 * 60 * 60 * 1000;
}

async function gmailGet<T>(token: string, path: string, params: URLSearchParams): Promise<T> {
  const res = await fetch(`${GMAIL_API}/${path}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new GmailAccessRevokedError();
  if (!res.ok) throw new Error(`Gmail answered ${res.status} for ${path.split("/")[0]}.`);
  return (await res.json()) as T;
}

interface Part {
  mimeType?: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}

/** Corre `fn` sobre cada elemento, con a lo sumo `limit` a la vez, en orden. */
async function mapLimited<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * Saca los bloques `<style>` y `<script>` recorriendo el texto una sola vez.
 * Una expresión regular con retroceso tenía costo cuadrático ante muchas
 * aperturas sin cierre, que es lo que puede mandar cualquiera.
 */
function dropBlocks(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let i = 0;
  while (i < html.length) {
    const s = lower.indexOf("<script", i);
    const t = lower.indexOf("<style", i);
    const start = s === -1 ? t : t === -1 ? s : Math.min(s, t);
    if (start === -1) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, start);
    const tag = start === s ? "</script" : "</style";
    const end = lower.indexOf(tag, start);
    if (end === -1) break; // sin cierre: lo que sigue es parte del bloque
    const close = lower.indexOf(">", end);
    i = close === -1 ? html.length : close + 1;
  }
  return out;
}

function decode(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

function findPart(part: Part | undefined, mime: string): string | null {
  if (!part) return null;
  if (part.mimeType === mime && part.body?.data) return decode(part.body.data);
  for (const p of part.parts ?? []) {
    const found = findPart(p, mime);
    if (found !== null) return found;
  }
  return null;
}

/**
 * El texto de un correo: la parte de texto plano, o el HTML sin etiquetas si
 * no hay otra, recortado. No se intenta reconstruir la presentación; el que lo
 * lee es un asistente.
 */
export function extractBody(payload: Part | undefined): string {
  const plain = findPart(payload, "text/plain");
  const text =
    plain ??
    dropBlocks((findPart(payload, "text/html") ?? "").slice(0, HTML_LIMIT))
      .replace(/<br\s*\/?>|<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
  const clean = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return clean.length > BODY_LIMIT ? `${clean.slice(0, BODY_LIMIT)}…` : clean;
}

function headerMap(headers: { name: string; value: string }[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const h of headers ?? []) out[h.name.toLowerCase()] = h.value;
  return out;
}

function threadLink(threadId: string): string {
  return `https://mail.google.com/mail/u/0/#all/${threadId}`;
}

/**
 * Los mensajes que coinciden con la búsqueda acotada, los más recientes primero.
 * Cada uno se vuelve a filtrar con `isReachable`: lo que no cumple los límites
 * de Roadmap IT no se devuelve aunque Gmail lo haya incluido.
 */
export async function searchMessages(
  token: string,
  q: string,
  days: number,
  max: number
): Promise<GmailMessage[]> {
  const list = await gmailGet<{ messages?: { id: string }[] }>(
    token,
    "messages",
    new URLSearchParams({ q: boundedQuery(q, days), maxResults: String(max) })
  );
  const ids = (list.messages ?? []).map((m) => m.id);
  const now = Date.now();
  const all = await mapLimited(ids, CONCURRENCY, async (id) => {
    const m = await gmailGet<{
      id: string;
      threadId: string;
      internalDate?: string;
      labelIds?: string[];
      snippet?: string;
      payload?: Part;
    }>(token, `messages/${id}`, new URLSearchParams({ format: "full" }));
    const internalDate = Number(m.internalDate ?? 0);
    const reachable = isReachable(
      { id: m.id, threadId: m.threadId, internalDate, labelIds: m.labelIds ?? [], headers: {} },
      now,
      days
    );
    if (!reachable) return null;
    const h = headerMap(m.payload?.headers);
    return {
      id: m.id,
      threadId: m.threadId,
      date: new Date(internalDate).toISOString(),
      from: h.from ?? "",
      to: h.to ?? "",
      cc: h.cc ?? "",
      subject: h.subject ?? "",
      snippet: m.snippet ?? "",
      body: extractBody(m.payload),
      link: threadLink(m.threadId),
    };
  });
  return all.filter((m): m is GmailMessage => m !== null);
}

/**
 * La dirección de la cuenta de Google que dio el permiso. Alcanza con la
 * lectura: no hace falta pedir `openid email`, que la guarda de scopes
 * rechazaría.
 */
export async function profileEmail(token: string): Promise<string> {
  const p = await gmailGet<{ emailAddress?: string }>(token, "profile", new URLSearchParams());
  if (!p.emailAddress) throw new Error("Gmail did not report which account was connected.");
  return p.emailAddress.toLowerCase();
}

/** Encabezados y etiquetas de un mensaje, sin su cuerpo. */
export async function getMessageMeta(token: string, id: string): Promise<GmailMessageMeta> {
  const params = new URLSearchParams({ format: "metadata" });
  for (const name of ["From", "Reply-To", "To", "Cc", "Subject", "Message-ID", "References"]) {
    params.append("metadataHeaders", name);
  }
  const m = await gmailGet<{
    id: string;
    threadId: string;
    internalDate?: string;
    labelIds?: string[];
    payload?: Part;
  }>(token, `messages/${encodeURIComponent(id)}`, params);
  return {
    id: m.id,
    threadId: m.threadId,
    internalDate: Number(m.internalDate ?? 0),
    labelIds: m.labelIds ?? [],
    headers: headerMap(m.payload?.headers),
  };
}

/**
 * Crea un borrador en el Gmail de la persona. Queda ahí, sin enviar: el envío
 * lo hace la persona desde Gmail.
 */
export async function createDraft(
  token: string,
  raw: string,
  threadId?: string
): Promise<{ draftId: string; link: string }> {
  const res = await fetch(`${GMAIL_API}/drafts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw, ...(threadId ? { threadId } : {}) } }),
  });
  if (res.status === 401) throw new GmailAccessRevokedError();
  if (!res.ok) throw new Error(`Gmail answered ${res.status} when creating the draft.`);
  const body = (await res.json()) as { id: string; message?: { threadId?: string } };
  return {
    draftId: body.id,
    link: threadId ? threadLink(threadId) : "https://mail.google.com/mail/u/0/#drafts",
  };
}
