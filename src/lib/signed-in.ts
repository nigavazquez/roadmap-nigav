/**
 * "¿Esta persona inició sesión alguna vez?", con una sola respuesta.
 *
 * Había dos formas de contestarlo y no coincidían. `User.isPlaceholder` es una
 * marca guardada: la prenden los caminos de alta que crean gente que todavía no
 * tiene cuenta —el importador de ADO, el alta por invitación— y la apaga el
 * primer ingreso real (`./auth/claim-placeholder.ts`). Una fila en `Account` es
 * el hecho: sólo existe si alguien entró con Google. `listAllUsers` ya usaba el
 * hecho; cuatro controles usaban la marca.
 *
 * La marca se quedó vieja durante meses porque nadie la apagaba, y cuatro
 * controles le negaron a Martín Paz —que tenía su `Account` desde el primer
 * día— emitir una credencial MCP, usar una, operar el servidor MCP y ser
 * mencionado. Arreglar el apagado era necesario pero no suficiente: seguía
 * dependiendo de que el dato estuviera limpio, que es justo lo que había
 * fallado, y sólo se limpia cuando la persona vuelve a pasar por el ingreso
 * —con sesiones JWT, alguien que ya está adentro no vuelve a pasar en semanas—.
 *
 * Así que el control ya no se cree la marca sola: **niega sólo cuando la marca y
 * el hecho coinciden en que no entró.** Una marca vieja no le quita nada a quien
 * tiene cuenta, y así el arreglo no espera a que el dato se corrija.
 *
 * Por qué no se mira únicamente `Account`, que sería más corto: el ingreso local
 * de desarrollo no crea cuentas. Preguntando sólo por el hecho, en una máquina
 * de desarrollo nadie habría entrado nunca y no habría con qué operar el
 * servidor MCP. La marca es lo que distingue "no tiene cuenta porque nunca
 * entró" de "no tiene cuenta porque acá no se entra con Google".
 */

import type { Prisma } from "@prisma/client";

/** Lo que hay que leer de una persona para poder decidirlo. */
export interface SignInFacts {
  isPlaceholder: boolean;
  /** Cuántas cuentas de proveedor tiene vinculadas. */
  accounts: number;
}

/** `select` de Prisma que trae exactamente esos dos datos. */
export const SIGN_IN_SELECT = {
  isPlaceholder: true,
  _count: { select: { accounts: true } },
} as const;

/** Normaliza lo que devuelve `SIGN_IN_SELECT` a la forma que se decide. */
export function factsOf(row: {
  isPlaceholder: boolean;
  _count: { accounts: number };
}): SignInFacts {
  return { isPlaceholder: row.isPlaceholder, accounts: row._count.accounts };
}

/** `false` sólo si la marca y el hecho coinciden en que no entró. */
export function hasSignedIn(facts: SignInFacts): boolean {
  return !facts.isPlaceholder || facts.accounts > 0;
}

/**
 * El mismo criterio como filtro, para las lecturas que traen listas.
 *
 * `some: {}` es "tiene al menos una cuenta". Va dentro de un `OR` y no como dos
 * condiciones sueltas para que sea la misma regla que `hasSignedIn` y no su
 * parecida.
 */
export const SIGNED_IN_WHERE: Prisma.UserWhereInput = {
  OR: [{ isPlaceholder: false }, { accounts: { some: {} } }],
};
