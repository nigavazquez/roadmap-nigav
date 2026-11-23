/**
 * Catálogo de áreas que piden. No es lo mismo que la tribu: la tribu es a quién
 * se le pide, el área es desde dónde piden. En la planilla de origen conviven en
 * dos columnas distintas y hay que conservarlas separadas —Finance le pide a
 * Platforms todo el tiempo—.
 *
 * Sale de los valores con los que se cargó el Q3. Se curó en dos lugares:
 * `Finanzas` era `Finance` en castellano y `Devops` era `DevOps` mal escrito.
 * Fusionar de más sería peor: `Comercial` y `Comercial / Marketplace` suenan
 * parecido pero pueden ser dos equipos, y esa no es una decisión que le toque
 * tomar a un catálogo.
 *
 * Edge-safe: no importar Prisma ni `server-only` aquí.
 */
export const AREAS: string[] = [
  "CEO",
  "Finance",
  "Comex",
  "Producto",
  "Comercial",
  "Comercial / Marketplace",
  "Canal Tradicional",
  "Content / Performance",
  "Revenue & Growth",
  "CX",
  "Warehouse & Logistic",
  "WebApp",
  "Cloud Engineering",
  "IA Engineering",
  "Infraestructura",
  "DevOps",
  "Data",
];

/** Grafías de la planilla que no coinciden con el catálogo. */
export const AREA_ALIASES: Record<string, string> = {
  Finanzas: "Finance",
  Devops: "DevOps",
  "Warehouse & logistic": "Warehouse & Logistic",
};

/**
 * Resuelve el área contra el catálogo, o `null` si no se reconoce. Mismo
 * criterio que las tribus: antes que adivinar, señalar.
 */
export function resolveArea(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (AREAS.includes(trimmed)) return trimmed;
  return AREA_ALIASES[trimmed] ?? null;
}
