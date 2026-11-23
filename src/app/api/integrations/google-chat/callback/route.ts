import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/rbac/session";
import { connect } from "@/modules/google-chat/service";
import { callbackUrl, publicUrl, verifyState } from "@/modules/google-chat/oauth-state";
import { ValidationError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Vuelta del consentimiento de Google.
 *
 * Se acepta sólo con un `state` que Roadmap IT firmó para la misma persona que tiene
 * la sesión. Después `connect` aplica la guarda de permisos: si Google concedió
 * algo más que lectura, no se guarda nada.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (result: string) =>
    NextResponse.redirect(publicUrl(`/settings?chat=${result}#google-chat`));

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(publicUrl("/login"));

  // La persona canceló en la pantalla de Google.
  if (url.searchParams.get("error")) return back("cancelled");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  if (!code || !verifyState(state, user.id)) return back("invalid");

  try {
    await connect(user.id, code, callbackUrl());
    return back("connected");
  } catch (error) {
    return back(error instanceof ValidationError ? "rejected" : "error");
  }
}
