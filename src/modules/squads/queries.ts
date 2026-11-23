import "server-only";
import { prisma } from "@/lib/prisma";

export async function listSquads() {
  return prisma.squad.findMany({
    orderBy: { name: "asc" },
    include: {
      /*
        Los integrantes vienen con su rol porque la columna "Technical Lead" de
        la administración sale de acá: quién conduce el squad ya no es un campo
        del squad sino un hecho de su gente, y pueden ser ninguno o varios.
      */
      members: {
        where: { deletedAt: null },
        select: { id: true, name: true, email: true, role: true },
      },
      _count: { select: { roadmaps: true } },
    },
  });
}

export type SquadListItem = Awaited<ReturnType<typeof listSquads>>[number];

export async function getSquad(id: string) {
  return prisma.squad.findFirst({
    where: { id },
    include: {
      members: {
        where: { deletedAt: null },
        select: { id: true, name: true, email: true, role: true },
      },
    },
  });
}

/** Opciones para el selector de squad en el formulario de roadmap. */
/**
 * Squads que se le pueden ofrecer a alguien en el selector de alcance.
 *
 * `undefined` significa todos, y es el caso de quien no tiene tribu. Con tribu
 * se ofrece sólo lo suyo: el selector acota dentro de lo permitido, nunca
 * amplía.
 */
export async function listSquadOptions(squadIds?: string[]) {
  return prisma.squad.findMany({
    where: { isActive: true, ...(squadIds ? { id: { in: squadIds } } : {}) },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/*
  `isLeadOfAnySquad` vivía acá y contestaba, con una consulta, lo que hoy
  contesta `user.role === "TECHNICAL_LEAD"` sin ir a la base.
*/
