import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/rbac/session";
import { isGmailEnabled } from "@/modules/gmail/service";
import { CALLBACK_PATH, consentUrl } from "@/modules/gmail/client";
import { createState, publicUrl } from "@/modules/google-chat/oauth-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Arranca el consentimiento de Google para Gmail. Aparte del login y aparte de
 * Chat: ninguno de los dos concede acceso al correo.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(publicUrl("/login"));
  if (!isGmailEnabled()) {
    return NextResponse.redirect(publicUrl("/settings?gmail=disabled#gmail"));
  }
  return NextResponse.redirect(
    consentUrl(publicUrl(CALLBACK_PATH), createState(user.id, Date.now(), "gmail"), user.email)
  );
}
