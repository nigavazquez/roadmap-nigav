import { prisma } from "@/lib/prisma";

/**
 * Squad de prueba por nombre, creándolo si no está.
 *
 * Era un `upsert` por nombre en diez archivos. Dejó de poder serlo cuando la
 * unicidad del nombre pasó a valer sólo sobre lo no eliminado: sin restricción
 * única simple, Prisma ya no expone `where: { name }`.
 *
 * `findFirst` es además lo correcto acá, porque —a diferencia de `findUnique`—
 * excluye lo eliminado: un squad de prueba que un test anterior borró no se
 * reutiliza, se crea de nuevo.
 */
export async function ensureSquad(name: string, tribes: string[] = []) {
  const existente = await prisma.squad.findFirst({ where: { name } });
  if (existente) return existente;
  return prisma.squad.create({ data: { name, tribes } });
}
