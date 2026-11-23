import "server-only";
import { BRAND_FULL, BRAND_HEX, BRAND_NAME } from "@/config/brand";

/**
 * Capa de envío de emails. Usa Resend (API HTTP) si está configurado
 * (RESEND_API_KEY + EMAIL_FROM). Si no, es un no-op: la app funciona igual.
 * Nunca lanza: el envío de correo es "best-effort".
 */
const RESEND_ENDPOINT = "https://api.resend.com/emails";

export function isEmailEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
}): Promise<boolean> {
  if (!isEmailEnabled()) {
    if (process.env.NODE_ENV === "development") {
      console.log(`[email:skip] ${input.to} — ${input.subject}`);
    }
    return false;
  }
  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });
    if (!res.ok) {
      console.error("[email:error]", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email:error]", error);
    return false;
  }
}

/** Construye una URL absoluta de la app a partir de un path (o null si no hay base). */
export function appUrl(path?: string | null): string | null {
  const base = (process.env.APP_URL ?? process.env.AUTH_URL ?? "").replace(
    /\/$/,
    ""
  );
  if (!base) return null;
  if (!path) return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plantilla HTML simple y profesional para una notificación. */
export function notificationEmailHtml(
  title: string,
  body: string | null | undefined,
  url: string | null
): string {
  const button = url
    ? `<p style="margin:24px 0"><a href="${url}" style="background:${BRAND_HEX.primary};color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Abrir en ${BRAND_NAME}</a></p>`
    : "";
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;color:${BRAND_HEX.foreground}">
    <h2 style="font-size:18px;margin:0 0 8px">${escapeHtml(title)}</h2>
    ${body ? `<p style="color:${BRAND_HEX.muted};line-height:1.5">${escapeHtml(body)}</p>` : ""}
    ${button}
    <hr style="border:none;border-top:1px solid ${BRAND_HEX.border};margin:24px 0"/>
    <p style="color:${BRAND_HEX.subtle};font-size:12px">${BRAND_FULL}</p>
  </div>`;
}
