import "server-only";
import { prisma } from "@/lib/prisma";

export interface TagVM {
  name: string;
  slug: string;
}

export interface TagCatalogEntry extends TagVM {
  /** Cuántas tareas la tienen. Es lo que ordena el autocompletado. */
  uses: number;
}

/**
 * El catálogo de etiquetas del alcance, lo más usado primero.
 *
 * El orden por uso es lo que hace tolerable el alta por tipeo: el catálogo se
 * ensucia con etiquetas de un solo uso —es el costo de no pedir alta previa— y
 * ordenar por cantidad de tareas manda esa basura al fondo sin necesidad de
 * limpiarla.
 *
 * Un mismo nombre puede venir de dos squads distintos, porque el catálogo es
 * por squad. Se colapsan por `slug` sumando usos: quien mira dos squads a la vez
 * quiere una entrada por palabra, no dos iguales.
 */
export async function listTagCatalog(
  squadIds?: string[] | null
): Promise<TagCatalogEntry[]> {
  const rows = await prisma.tag.findMany({
    // El squad está en la propia fila: el catálogo cuelga del squad, no del
    // roadmap, así que no hace falta el recorrido de `taskScope`.
    where: squadIds ? { squadId: { in: squadIds } } : {},
    select: {
      name: true,
      slug: true,
      _count: { select: { taskTags: true } },
    },
  });

  const porSlug = new Map<string, TagCatalogEntry>();
  for (const r of rows) {
    const previa = porSlug.get(r.slug);
    if (previa) previa.uses += r._count.taskTags;
    else porSlug.set(r.slug, { name: r.name, slug: r.slug, uses: r._count.taskTags });
  }

  return [...porSlug.values()].sort(
    (a, b) => b.uses - a.uses || a.name.localeCompare(b.name, "es")
  );
}

/** Las etiquetas de una tarea, en el orden en que se las puso. */
export async function listTaskTags(taskId: string): Promise<TagVM[]> {
  const rows = await prisma.taskTag.findMany({
    where: { taskId },
    orderBy: { createdAt: "asc" },
    select: { tag: { select: { name: true, slug: true } } },
  });
  return rows.map((r) => r.tag);
}
