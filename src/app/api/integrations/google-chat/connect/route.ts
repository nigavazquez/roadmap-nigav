import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/rbac/session";
import { isChatEnabled } from "@/modules/google-chat/crypto";
import { consentUrl } from "@/modules/google-chat/client";
import { callbackUrl, createState, publicUrl } from "@/modules/google-chat/oauth-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Arranca el consentimiento de Google para leer Chat.
 *
 * Es un flujo aparte del login a propósito: entrar a Roadmap IT no concede lectura de
 * Chat, y quien no la conecta nunca ve este pedido.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(publicUrl("/login"));
  if (!isChatEnabled()) {
    return NextResponse.redirect(publicUrl("/settings?chat=disabled#google-chat"));
  }
  return NextResponse.redirect(consentUrl(callbackUrl(), createState(user.id), user.email));
}
