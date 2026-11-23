import "server-only";

/**
 * El único lugar de Roadmap IT que habla con Google Chat.
 *
 * SÓLO LECTURA POR CONSTRUCCIÓN. Contra `chat.googleapis.com` hay únicamente
 * GETs: listar espacios y listar mensajes. No hay código para enviar, editar ni
 * borrar, y un test falla si aparece. La garantía no es un filtro que bloquee
 * escrituras: es que el código de escritura no existe.
 *
 * Los dos POST de este archivo van contra `oauth2.googleapis.com`, no contra
 * Chat: canjear el permiso por un token de acceso, y revocarlo al desconectar.
 *
 * Las garantías vienen de `platform-ai/tools/chat_read.py`, que Plataforma ya
 * usa: los mismos tres scopes de lectura y la misma guarda sobre lo que Google
 * concede. Lo que cambia es la custodia del permiso, que acá guarda Roadmap IT
 * cifrado en lugar de un archivo en la máquina de cada persona.
 */

/** Los únicos permisos que se piden y los únicos que se aceptan. */
export const SCOPES = [
  "https://www.googleapis.com/auth/chat.spaces.readonly",
  "https://www.googleapis.com/auth/chat.messages.readonly",
  "https://www.googleapis.com/auth/chat.memberships.readonly",
] as const;

const CHAT_API = "https://chat.googleapis.com/v1";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

/** Tope de páginas por lectura: un espacio muy activo no puede tomar el servidor. */
const MAX_PAGES = 5;

/** Los mensajes directos no se ofrecen: no es trabajo del proyecto y no se eligen. */
const READABLE_SPACE_TYPES = new Set(["SPACE", "GROUP_CHAT"]);

/** Google rechazó el permiso guardado: la persona tiene que volver a conectar. */
export class ChatAccessRevokedError extends Error {
  constructor() {
    super("Google no longer accepts this connection. Reconnect Google Chat in Settings.");
    this.name = "ChatAccessRevokedError";
  }
}

export interface ChatSpace {
  name: string;
  displayName: string;
  spaceType: string;
  /** Nombres de las personas, sólo para chats grupales: es lo único que los identifica. */
  members?: string[];
}

export interface ChatMessage {
  name: string;
  createTime: string;
  sender: string;
  senderDisplayName: string | null;
  text: string;
  thread: string | null;
  link: string;
}

function oauthClient() {
  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;
  if (!clientId || !clientSecret) throw new Error("The Google OAuth client is not configured.");
  return { clientId, clientSecret };
}

/**
 * La URL del consentimiento.
 *
 * Sin `include_granted_scopes` a propósito: con ese parámetro Google mezcla en
 * el token los permisos que la persona ya le haya dado a este cliente, y el del
 * login es el mismo. `prompt=consent` fuerza a que Google devuelva el permiso
 * duradero aunque la persona ya haya aceptado antes.
 */
export function consentUrl(redirectUri: string, state: string, loginHint?: string): string {
  const params = new URLSearchParams({
    client_id: oauthClient().clientId,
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

/** Canjea el código del consentimiento por el permiso duradero y lo que Google concedió. */
export async function exchangeCode(
  code: string,
  redirectUri: string
): Promise<{ refreshToken: string; grantedScopes: string[] }> {
  const { clientId, clientSecret } = oauthClient();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const body = (await res.json()) as {
    refresh_token?: string;
    scope?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(`Google rejected the authorization (${body.error ?? res.status}).`);
  if (!body.refresh_token) {
    throw new Error("Google did not return a lasting permission. Try connecting again.");
  }
  return {
    refreshToken: body.refresh_token,
    grantedScopes: (body.scope ?? "").split(/\s+/).filter(Boolean),
  };
}

/**
 * Lo que Google concedió que no sea uno de los tres scopes de lectura.
 *
 * Vacío significa que el permiso se puede guardar. Cualquier otra cosa, que no:
 * una conexión que pueda escribir no se conserva aunque la pantalla de
 * consentimiento haya quedado mal configurada.
 */
export function unexpectedScopes(granted: string[]): string[] {
  const allowed = new Set<string>(SCOPES);
  return granted.filter((s) => !allowed.has(s)).sort();
}

/** Canjea el permiso guardado por un token de acceso, que vive sólo en memoria. */
export async function accessToken(refreshToken: string): Promise<string> {
  const { clientId, clientSecret } = oauthClient();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  const body = (await res.json()) as { access_token?: string; error?: string };
  if (body.error === "invalid_grant") throw new ChatAccessRevokedError();
  if (!res.ok || !body.access_token) {
    throw new Error(`Google did not issue an access token (${body.error ?? res.status}).`);
  }
  return body.access_token;
}

/** Revoca el permiso ante Google. Si ya estaba revocado, no es un error. */
export async function revoke(refreshToken: string): Promise<void> {
  await fetch(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshToken }),
  });
}

async function chatGet<T>(token: string, path: string, params: Record<string, string>): Promise<T> {
  const url = `${CHAT_API}/${path}?${new URLSearchParams(params).toString()}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ChatAccessRevokedError();
  if (!res.ok) throw new Error(`Google Chat answered ${res.status} for ${path}.`);
  return (await res.json()) as T;
}

/** Espacios y chats grupales de la persona. Los mensajes directos quedan afuera. */
export async function listSpaces(token: string): Promise<ChatSpace[]> {
  const out: ChatSpace[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await chatGet<{
      spaces?: { name: string; displayName?: string; spaceType?: string }[];
      nextPageToken?: string;
    }>(token, "spaces", { pageSize: "1000", ...(pageToken ? { pageToken } : {}) });
    for (const s of data.spaces ?? []) {
      const type = s.spaceType ?? "";
      if (!READABLE_SPACE_TYPES.has(type)) continue;
      out.push({ name: s.name, displayName: s.displayName || s.name, spaceType: type });
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

/**
 * Nombres de las personas de un espacio, para poder buscar un chat grupal por
 * quién está. Google no les da nombre a esos chats, así que sin esto se ven
 * como `spaces/AAQ…`. Si Google no devuelve el nombre de alguien, se omite.
 */
export async function listMemberNames(token: string, space: string): Promise<string[]> {
  const data = await chatGet<{
    memberships?: { member?: { displayName?: string; type?: string } }[];
  }>(token, `${space}/members`, { pageSize: "100" });
  return (data.memberships ?? [])
    .filter((m) => m.member?.type !== "BOT")
    .map((m) => m.member?.displayName?.trim() ?? "")
    .filter(Boolean);
}

/**
 * El enlace al hilo en la web de Chat. La API no devuelve uno por mensaje; el
 * del hilo es el que abre la conversación en contexto.
 */
function linkFor(space: string, thread: string | null): string {
  const spaceId = space.replace(/^spaces\//, "");
  const threadId = thread?.split("/threads/")[1];
  return threadId
    ? `https://chat.google.com/room/${spaceId}/${threadId}`
    : `https://chat.google.com/room/${spaceId}`;
}

/** Mensajes de un espacio desde `since`, los más recientes primero, hasta `limit`. */
export async function listMessages(
  token: string,
  space: string,
  since: Date,
  limit: number
): Promise<ChatMessage[]> {
  const out: ChatMessage[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES && out.length < limit; page++) {
    const data = await chatGet<{
      messages?: {
        name: string;
        createTime: string;
        text?: string;
        sender?: { name?: string; displayName?: string };
        thread?: { name?: string };
      }[];
      nextPageToken?: string;
    }>(token, `${space}/messages`, {
      pageSize: "1000",
      orderBy: "createTime desc",
      filter: `createTime > "${since.toISOString()}"`,
      ...(pageToken ? { pageToken } : {}),
    });
    for (const m of data.messages ?? []) {
      const thread = m.thread?.name ?? null;
      out.push({
        name: m.name,
        createTime: m.createTime,
        sender: m.sender?.name ?? "",
        senderDisplayName: m.sender?.displayName || null,
        text: m.text ?? "",
        thread,
        link: linkFor(space, thread),
      });
      if (out.length >= limit) break;
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}
