"use server";
import { cookies } from "next/headers";
import { SQUAD_COOKIE } from "@/lib/squad-context";

/** Persiste el squad activo. Cadena vacía/null → "All" (borra la cookie). */
export async function setActiveSquad(squadId: string | null): Promise<void> {
  const store = await cookies();
  if (!squadId) {
    store.delete(SQUAD_COOKIE);
  } else {
    store.set(SQUAD_COOKIE, squadId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
}
