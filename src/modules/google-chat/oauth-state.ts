import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * El `state` del consentimiento de Google, firmado.
 *
 * Lleva a quién pertenece y cuándo vence, firmado con `AUTH_SECRET`. El callback
 * sólo acepta un `state` que haya firmado Roadmap IT para la misma persona que tiene
 * la sesión abierta: así nadie puede atar su cuenta de Google a la conexión de
 * otro, ni reusar un consentimiento viejo.
 *
 * `flow` ata además el `state` a un consentimiento: uno firmado para Gmail no
 * sirve en la vuelta de Chat, ni al revés. Chat firma sin flujo, como antes, así
 * que su formato no cambió.
 */

const TTL_MS = 10 * 60 * 1000;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not configured.");
  return s;
}

function sign(payload: string, flow?: string): string {
  return createHmac("sha256", secret())
    .update(flow ? `${flow}|${payload}` : payload)
    .digest("base64url");
}

export function createState(userId: string, now = Date.now(), flow?: string): string {
  const payload = `${userId}.${now + TTL_MS}.${randomBytes(12).toString("base64url")}`;
  return `${payload}.${sign(payload, flow)}`;
}

/** `true` sólo si Roadmap IT firmó este `state`, para esta persona y este flujo, y no venció. */
export function verifyState(
  state: string,
  userId: string,
  now = Date.now(),
  flow?: string
): boolean {
  const parts = state.split(".");
  if (parts.length !== 4) return false;
  const [owner, exp, nonce, sig] = parts;
  const expected = Buffer.from(sign(`${owner}.${exp}.${nonce}`, flow));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  return owner === userId && Number(exp) > now;
}

/**
 * Una dirección pública de Roadmap IT. Sale del entorno y nunca del request: adentro
 * del contenedor, detrás de Caddy, el request dice `http://localhost:3000`, y
 * redirigir ahí manda al navegador a una máquina que no es la suya.
 */
export function publicUrl(path: string): string {
  const base = (process.env.AUTH_URL ?? process.env.APP_URL ?? "https://roadmap.example.com").replace(
    /\/$/,
    ""
  );
  return `${base}${path}`;
}

/** El redirect registrado en el cliente OAuth. */
export function callbackUrl(): string {
  return publicUrl("/api/integrations/google-chat/callback");
}
