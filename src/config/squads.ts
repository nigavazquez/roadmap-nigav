/**
 * Catálogo de tribus del Área de Tecnología. Las tribus NO son una entidad de
 * base: se guardan como `Squad.tribes: String[]`. Esta lista curada alimenta el
 * selector del formulario de squad; se puede escribir cualquier valor libre.
 *
 * Edge-safe: no importar Prisma ni server-only aquí.
 */
export const TRIBES: string[] = [
  "Platforms",
  "Revenue&Growth and Digital Products",
  "Finance&ERP",
  "Planning",
  "Operations",
  "Product",
];
