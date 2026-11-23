import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/rbac/session";
import { WrongAccountError, connect } from "@/modules/gmail/service";
import { CALLBACK_PATH } from "@/modules/gmail/client";
import { publicUrl, verifyState } from "@/modules/google-chat/oauth-state";
import { ValidationError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Vuelta del consentimiento de Gmail. Sólo con un `state` que Roadmap IT firmó para la
 * misma persona que tiene la sesión; después `connect` aplica la guarda de
 * permisos.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (result: string) =>
    NextResponse.redirect(publicUrl(`/settings?gmail=${result}#gmail`));

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(publicUrl("/login"));

  if (url.searchParams.get("error")) return back("cancelled");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  if (!code || !verifyState(state, user.id, Date.now(), "gmail")) return back("invalid");

  try {
    await connect(user.id, code, publicUrl(CALLBACK_PATH));
    return back("connected");
  } catch (error) {
    if (error instanceof WrongAccountError) return back("wrong_account");
    return back(error instanceof ValidationError ? "rejected" : "error");
  }
}
