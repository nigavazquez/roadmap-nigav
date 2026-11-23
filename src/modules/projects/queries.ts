import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { projectScope } from "@/lib/squad-filter";
import { parseCommitPeriod } from "@/lib/business";

export interface ProjectFilters {
  roadmapId?: string;
  status?: string;
  priority?: string;
  q?: string;
  /** Período de compromiso, "2026-Q4", o "none" para los que no tienen. */
  commit?: string;
  squadIds?: string[] | null;
}

/**
 * El filtro por período de compromiso. Exacto por tipo e inicio: un Q4 no
 * incluye a un proyecto comprometido para un mes de ese Q4 el día que existan
 * los dos. Un valor que no se reconoce no filtra nada, igual que un estado
 * desconocido en la URL.
 */
function commitWhere(commit: string | undefined): Prisma.ProjectWhereInput {
  if (!commit) return {};
  if (commit === "none") return { commitKind: null };
  const p = parseCommitPeriod(commit);
  return p ? { commitKind: p.kind, commitStart: p.start } : {};
}

/** Lista proyectos con filtros opcionales. */
export async function listProjects(filters: ProjectFilters = {}) {
  const { roadmapId, status, priority, q, commit, squadIds } = filters;
  const where: Prisma.ProjectWhereInput = {
    ...(roadmapId ? { roadmapId } : {}),
    ...(status ? { status: status as Prisma.ProjectWhereInput["status"] } : {}),
    ...(priority ? { priority: priority as Prisma.ProjectWhereInput["priority"] } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...commitWhere(commit),
    ...projectScope(squadIds),
  };

  return prisma.project.findMany({
    where,
    orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
    include: {
      roadmap: { select: { id: true, name: true, quarter: true, year: true } },
      owner: { select: { id: true, name: true, email: true, image: true } },
      category: { select: { id: true, name: true, color: true } },
      _count: { select: { tasks: true, risks: true, blockers: true } },
    },
  });
}

export type ProjectListItem = Awaited<ReturnType<typeof listProjects>>[number];

/*
  Acá vivían `getLedProjectIds` y `getContributorProjectIds`: dos consultas que
  devolvían en qué proyectos alguien era líder o colaborador, y con las que seis
  páginas decidían qué controles mostrar.

  Ya no hace falta preguntarlo. Qué puede hacer una persona lo dice su rol, y
  sobre qué puede hacerlo lo dice el alcance, que esas mismas páginas ya aplican
  al listar. Un conjunto de identificadores para responder algo que es una sola
  pregunta era el rodeo.
*/

/**
 * Detalle completo de un proyecto (o null si no existe/eliminado).
 *
 * `squadIds` acota igual que en los listados. No es opcional por comodidad: sin
 * él, entrar por el id salteaba el límite de la tribu —un enlace pegado en un
 * chat mostraba el proyecto de otra tribu entero— mientras la lista de al lado
 * lo respetaba. Fuera de alcance devuelve `null`, o sea la misma pantalla que
 * un id inexistente: un 403 confirmaría que el proyecto existe.
 */
export async function getProject(id: string, squadIds?: string[] | null) {
  return prisma.project.findFirst({
    where: { id, ...projectScope(squadIds) },
    include: {
      // `squadId` viene del roadmap: los sprints son de un squad, y el detalle
      // los necesita para ofrecerlos en el formulario de tarea.
      roadmap: {
        select: { id: true, name: true, quarter: true, year: true, squadId: true },
      },
      owner: { select: { id: true, name: true, email: true, image: true } },
      category: { select: { id: true, name: true, color: true } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, image: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      tasks: {
        where: { parentId: null },
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
        include: {
          _count: { select: { subtasks: true } },
          assignees: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
      },
      _count: {
        select: {
          tasks: true,
          risks: true,
          blockers: true,
          milestones: true,
          kpis: true,
        },
      },
    },
  });
}

export type ProjectDetail = NonNullable<Awaited<ReturnType<typeof getProject>>>;
