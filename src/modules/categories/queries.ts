import "server-only";
import { prisma } from "@/lib/prisma";

/** Categorías disponibles para clasificar proyectos. */
export async function listCategories() {
  return prisma.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true },
  });
}
