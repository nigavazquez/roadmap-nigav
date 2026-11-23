/**
 * Cuánto se parecen dos pedidos.
 *
 * Existe por una razón concreta: en la planilla de la que viene este proceso el
 * mismo pedido está escrito hasta cuatro veces —`API MP to BQ` ×4, `NS to BQ`
 * ×3— porque cargar no obliga a mirar si ya está. Cargar por conversación, que
 * es lo que agrega el servidor MCP, empeora eso: el asistente no recuerda lo que
 * cargó la semana pasada.
 *
 * Se calcula en la aplicación y no en la base a propósito. Una ronda tiene del
 * orden de cien pedidos, así que no hace falta índice; y así el resultado es
 * determinista y se puede probar sin levantar Postgres ni sumar una extensión a
 * una instalación que hoy no tiene ninguna.
 *
 * Edge-safe: sin Prisma ni `server-only`.
 */

/**
 * Baja a minúsculas, saca acentos y deja sólo letras, números y espacios.
 *
 * Los títulos reales vienen con barras, guiones y siglas pegadas —`P&P`,
 * `NS to BQ`, `/orders/ full endpoint`— así que la puntuación no distingue nada
 * y sólo ensucia la comparación.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Los trigramas de un texto, con el relleno de bordes habitual para que las
 * palabras cortas tengan con qué compararse.
 */
export function trigrams(text: string): Set<string> {
  const padded = `  ${normalize(text)} `;
  const out = new Set<string>();
  for (let i = 0; i < padded.length - 2; i += 1) {
    out.add(padded.slice(i, i + 3));
  }
  return out;
}

/**
 * Parecido entre dos textos, de 0 a 1, por Jaccard sobre sus trigramas.
 *
 * Dos textos vacíos no se parecen: dan 0 y no 1. Es deliberado — un pedido sin
 * título no debería emparejarse con otro sin título.
 */
export function similarity(a: string, b: string): number {
  // Se mira el texto normalizado y no el conjunto de trigramas: el relleno de
  // bordes hace que hasta un texto vacío produzca un trigrama, y entonces dos
  // vacíos darían 1.
  if (!normalize(a) || !normalize(b)) return 0;

  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return 0;

  let shared = 0;
  for (const gram of ta) if (tb.has(gram)) shared += 1;
  return shared / (ta.size + tb.size - shared);
}

/**
 * Umbral por encima del cual dos pedidos se consideran candidatos a duplicado.
 *
 * Calibrado contra los duplicados reales de la planilla: `API MP to BQ` contra
 * sí mismo queda muy por encima, y `/orders/ full endpoint` contra
 * `/items/ full endpoint (listing data)` —que comparten identificador pero son
 * dos pedidos distintos— queda por debajo. Es un umbral para **avisar**, no para
 * rechazar: quien carga confirma y sigue.
 */
export const DUPLICATE_THRESHOLD = 0.45;

export interface DuplicateCandidate<T> {
  item: T;
  score: number;
}

/**
 * Los pedidos de la ronda que se parecen al que se está por cargar, del más
 * parecido al menos.
 *
 * Se mide por tres lados y se queda con el mayor: título contra título, problema
 * contra problema, y todo contra todo. Dos pedidos pueden llamarse distinto y
 * describir el mismo dolor —`Otro nombre` y `API MP to BQ` para el mismo "traer
 * pagos a BigQuery"— y también al revés. Mirar sólo el texto completo diluye el
 * parecido del problema entre dos títulos que no se parecen en nada.
 */
export function findDuplicates<T>(
  candidate: { title: string; problem?: string | null },
  existing: readonly T[],
  read: (item: T) => { title: string; problem?: string | null },
  threshold: number = DUPLICATE_THRESHOLD
): DuplicateCandidate<T>[] {
  const fullOf = (v: { title: string; problem?: string | null }) =>
    `${v.title} ${v.problem ?? ""}`;

  return existing
    .map((item) => {
      const other = read(item);
      const score = Math.max(
        similarity(candidate.title, other.title),
        similarity(candidate.problem ?? "", other.problem ?? ""),
        similarity(fullOf(candidate), fullOf(other))
      );
      return { item, score };
    })
    .filter((c) => c.score >= threshold)
    .sort((a, b) => b.score - a.score);
}
