"use server";

import { cookies } from "next/headers";
import {
  WISHLIST_COLUMNS_COOKIE,
  type WishlistColumn,
} from "./columns";

/**
 * Persiste qué columnas se ven.
 *
 * Es una preferencia de quien mira, no un permiso: no hace falta autorizar nada,
 * y por eso no pasa por `authorize`. Lo que se guarda son nombres de columna, y
 * la lectura los valida contra el catálogo, así que una cookie manipulada no
 * consigue nada más que ver la tabla como viene de fábrica.
 */
export async function setWishlistColumns(
  columns: WishlistColumn[]
): Promise<void> {
  const store = await cookies();
  store.set(WISHLIST_COLUMNS_COOKIE, columns.join(","), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
