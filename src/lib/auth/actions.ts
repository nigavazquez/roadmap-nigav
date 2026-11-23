"use server";

import { signIn, signOut } from "@/lib/auth";
import { DEV_LOGIN_PROVIDER_ID, isDevLoginEnabled } from "@/lib/auth/config";

/** Inicia sesión con Google y redirige al dashboard. */
export async function signInWithGoogle() {
  await signIn("google", { redirectTo: "/dashboard" });
}

/**
 * Entra como un usuario de la base, sin Google. Sólo en desarrollo.
 *
 * Corta antes de llamar a `signIn` si la guarda está apagada: sin esto, la
 * acción quedaría expuesta como endpoint aunque el formulario no se dibuje.
 */
export async function signInAsDevUser(formData: FormData) {
  if (!isDevLoginEnabled()) return;
  await signIn(DEV_LOGIN_PROVIDER_ID, {
    email: String(formData.get("email") ?? ""),
    redirectTo: "/dashboard",
  });
}

/** Cierra la sesión y vuelve al login. */
export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
