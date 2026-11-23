import "server-only";
import { squadWhere } from "@/lib/squad-filter";
import { prisma } from "@/lib/prisma";

/**
 * Avance efectivo del roadmap: el valor declarado a mano si lo hay, y si no el
 * promedio de sus proyectos que mantiene el dominio en `derivedProgress`.
 */
function effectiveProgress(roadmap: {
  progress: number | null;
  derivedProgress: number;
}): number {
  return roadmap.progress ?? roadmap.derivedProgress;
}

/**
 * Lista roadmaps (excluye eliminados) con datos resumidos.
 */
export async function listRoadmaps(squadIds?: string[] | null) {
  const rows = await prisma.roadmap.findMany({
    where: squadIds ? squadWhere(squadIds) : undefined,
    orderBy: [{ year: "desc" }, { quarter: "desc" }, { createdAt: "desc" }],
    include: {
      owner: { select: { id: true, name: true, email: true, image: true } },
      squad: { select: { id: true, name: true, tribes: true } },
      _count: { select: { projects: true } },
    },
  });
  return rows.map((roadmap) => ({
    ...roadmap,
    progress: effectiveProgress(roadmap),
  }));
}

export type RoadmapListItem = Awaited<
  ReturnType<typeof listRoadmaps>
>[number];

/**
 * Obtiene un roadmap por id con sus proyectos (o null si no existe/eliminado).
 *
 * `squadIds` acota igual que en el listado: entrar por el id no puede ser la
 * puerta de atrás del límite de la tribu. Fuera de alcance devuelve `null`, la
 * misma respuesta que un id que no existe.
 */
export async function getRoadmap(id: string, squadIds?: string[] | null) {
  const roadmap = await prisma.roadmap.findFirst({
    where: { id, ...squadWhere(squadIds) },
    include: {
      owner: { select: { id: true, name: true, email: true, image: true } },
      squad: { select: { id: true, name: true, tribes: true } },
      projects: {
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
        include: {
          _count: { select: { tasks: true } },
          owner: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });
  if (!roadmap) return null;
  return { ...roadmap, progress: effectiveProgress(roadmap) };
}

export type RoadmapDetail = NonNullable<Awaited<ReturnType<typeof getRoadmap>>>;
