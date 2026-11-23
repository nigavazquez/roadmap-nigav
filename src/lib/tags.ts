/**
 * Normalización del nombre de una etiqueta.
 *
 * Las etiquetas son de alta por tipeo —quien tiene permiso de escritura crea una
 * escribiéndola, como en Azure DevOps— y eso trae su problema conocido: la misma
 * palabra escrita de tres formas termina siendo tres etiquetas, y filtrar por
 * una no encuentra el trabajo etiquetado con las otras.
 *
 * De ahí las dos columnas del catálogo: `slug` es la identidad —lo que compara
 * el índice único— y `name` es cómo se escribió la primera vez, que es lo que se
 * muestra. Nadie tiene que acordarse de tipear igual que el de al lado.
 *
 * Edge-safe y pura: la usan el dominio para escribir y la interfaz para
 * comparar lo que se está tipeando contra lo que ya está puesto.
 */

import { MAX_TAG_NAME } from "@/config/tasks";

/**
 * Cómo se muestra: sin espacios al borde ni repetidos, recortado al máximo.
 *
 * No se cambian mayúsculas ni acentos: si alguien escribió `Deuda Técnica`, eso
 * es lo que se guarda para mostrar.
 */
export function tagDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_NAME);
}

/**
 * La identidad: minúsculas, sin acentos, espacios colapsados a guión.
 *
 * Es lo que hace que `Deuda Técnica`, `deuda tecnica` y `Deuda  técnica` sean
 * una sola etiqueta. También es lo que viaja en la dirección al filtrar, así que
 * un recorte compartido no depende de cómo lo escribió quien lo armó.
 */
export function tagSlug(raw: string): string {
  return tagDisplayName(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Si el nombre, una vez normalizado, deja algo que valga la pena guardar. */
export function isUsableTagName(raw: string): boolean {
  return tagSlug(raw).length > 0;
}

/**
 * Nombres a etiquetas normalizadas, sin repetir y en el orden en que llegaron.
 *
 * Se descarta lo que no deja slug —un nombre de puros símbolos— en vez de
 * rechazar el juego completo: quien pegó una lista con una coma de más no tiene
 * por qué perder las etiquetas buenas.
 */
export function parseTagNames(
  raws: string[]
): { name: string; slug: string }[] {
  const vistos = new Set<string>();
  const out: { name: string; slug: string }[] = [];
  for (const raw of raws) {
    const slug = tagSlug(raw);
    if (!slug || vistos.has(slug)) continue;
    vistos.add(slug);
    out.push({ name: tagDisplayName(raw), slug });
  }
  return out;
}
