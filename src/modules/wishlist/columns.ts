/**
 * Qué columnas puede mostrar la tabla de la wishlist.
 *
 * Son las diecinueve de la planilla que este embudo reemplaza. La tabla arranca
 * mostrando ocho —las que sirven para mirar la ronda de un vistazo, con el
 * problema y el resultado esperado entre ellas: sin esos dos, la fila dice quién
 * pide pero no qué— y el resto se prende a mano.
 *
 * Que una columna esté vacía en todas las filas no es motivo para esconderla:
 * verla vacía es justamente lo que dice que falta completarla. Por eso la
 * elección es de quien mira y no del sistema.
 *
 * Edge-safe: sin Prisma ni `server-only`.
 */

export const WISHLIST_COLUMNS = {
  code: "Code",
  title: "Request",
  problem: "Problem",
  outcome: "Expected outcome",
  requesterArea: "Requesting area",
  tribe: "Tribe",
  requestedBy: "Requested by",
  owner: "Owner",
  impact: "Impact",
  urgency: "Urgency",
  score: "Score",
  priority: "Priority",
  okrRef: "OKR",
  kpiNote: "KPI",
  tshirt: "Size",
  rank: "Order",
  dependsOnTribes: "Depends on tribes",
  dependsOn: "Waits for",
  dependencyNotes: "Dependency detail",
  techRef: "Tech note",
  disposition: "Decision",
  submittedAt: "Date",
} as const;

export type WishlistColumn = keyof typeof WISHLIST_COLUMNS;

export const ALL_COLUMNS = Object.keys(WISHLIST_COLUMNS) as WishlistColumn[];

/**
 * Las que se ven sin tocar nada. El código y el pedido no se pueden apagar: sin
 * ellos la fila no se puede identificar ni accionar.
 */
export const DEFAULT_COLUMNS: WishlistColumn[] = [
  "code",
  "title",
  "problem",
  "outcome",
  "requesterArea",
  "impact",
  "priority",
  "requestedBy",
];

export const FIXED_COLUMNS: WishlistColumn[] = ["code", "title"];

export const WISHLIST_COLUMNS_COOKIE = "roadmap_wishlist_cols";

/**
 * Lee la elección guardada. Ante cualquier cosa rara —cookie vieja, nombre de
 * columna que ya no existe— vuelve a las de siempre en vez de romper la tabla.
 */
export function parseColumns(raw: string | undefined): WishlistColumn[] {
  if (!raw) return DEFAULT_COLUMNS;
  const pedidas = raw
    .split(",")
    .map((c) => c.trim())
    .filter((c): c is WishlistColumn => (ALL_COLUMNS as string[]).includes(c));
  if (pedidas.length === 0) return DEFAULT_COLUMNS;

  // Las fijas van siempre, y en el orden del catálogo para que la tabla no
  // cambie de forma según el orden en que alguien las fue prendiendo.
  const elegidas = new Set([...FIXED_COLUMNS, ...pedidas]);
  return ALL_COLUMNS.filter((c) => elegidas.has(c));
}
