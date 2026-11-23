import "server-only";
import { addDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { fromDateInput, toDateInputValue } from "@/lib/dates";
import { projectScope } from "@/lib/squad-filter";
import type {
  PriorityName,
  ProjectStatusName,
} from "@/config/enums";

function startOfTodayAR(): Date {
  return fromDateInput(toDateInputValue(new Date())) ?? new Date();
}

const OPEN_TASK_STATUSES = ["COMPLETED", "CANCELLED"] as const;

/**
 * Datos del dashboard. Si se pasa `roadmapId`, todas las métricas se acotan a
 * los proyectos (y sus tareas/riesgos/hitos) de ese roadmap; si no, es global.
 */
export async function getDashboardData(roadmapId?: string, squadIds?: string[] | null) {
  const today = startOfTodayAR();
  const in5Days = addDays(today, 5);

  // Filtros reutilizables según el roadmap y/o squad seleccionado.
  const projectWhere = { ...(roadmapId ? { roadmapId } : {}), ...projectScope(squadIds) };
  const inRoadmapProject = {
    ...(roadmapId ? { roadmapId } : {}),
    ...projectScope(squadIds),
  };
  const inRoadmap = Object.keys(inRoadmapProject).length
    ? { project: inRoadmapProject }
    : {};

  const [
    totalProjects,
    statusGroups,
    priorityGroups,
    progressAgg,
    budgetAgg,
    tasksOverdue,
    tasksDueSoon,
    blockedProjects,
    dueSoonTasks,
    recentActivity,
    topRisks,
    upcomingMilestones,
  ] = await Promise.all([
    prisma.project.count({ where: projectWhere }),
    prisma.project.groupBy({ by: ["status"], where: projectWhere, _count: { _all: true } }),
    prisma.project.groupBy({ by: ["priority"], where: projectWhere, _count: { _all: true } }),
    prisma.project.aggregate({ where: projectWhere, _avg: { progress: true } }),
    prisma.project.aggregate({
      where: projectWhere,
      _sum: { budgetPlanned: true, budgetActual: true },
    }),
    prisma.task.count({
      where: {
        dueDate: { lt: today },
        status: { notIn: [...OPEN_TASK_STATUSES] },
        ...inRoadmap,
      },
    }),
    prisma.task.count({
      where: {
        dueDate: { gte: today, lte: in5Days },
        status: { notIn: [...OPEN_TASK_STATUSES] },
        ...inRoadmap,
      },
    }),
    prisma.project.findMany({
      where: { status: "BLOCKED", ...projectWhere },
      select: { id: true, name: true, priority: true },
      orderBy: { priority: "asc" },
      take: 6,
    }),
    prisma.task.findMany({
      where: {
        dueDate: { gte: today, lte: in5Days },
        status: { notIn: [...OPEN_TASK_STATUSES] },
        ...inRoadmap,
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        projectId: true,
        project: { select: { name: true } },
      },
      orderBy: { dueDate: "asc" },
      take: 6,
    }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.risk.findMany({
      where: { level: { in: ["CRITICAL", "HIGH"] }, status: { not: "CLOSED" }, ...inRoadmap },
      orderBy: { level: "desc" },
      take: 5,
      include: { project: { select: { id: true, name: true } } },
    }),
    prisma.milestone.findMany({
      where: { targetDate: { gte: today }, status: { not: "COMPLETED" }, ...inRoadmap },
      orderBy: { targetDate: "asc" },
      take: 5,
      include: { project: { select: { id: true, name: true } } },
    }),
  ]);

  const statusCounts = {} as Record<ProjectStatusName, number>;
  for (const g of statusGroups) {
    statusCounts[g.status as ProjectStatusName] = g._count._all;
  }
  const priorityCounts = {} as Record<PriorityName, number>;
  for (const g of priorityGroups) {
    priorityCounts[g.priority as PriorityName] = g._count._all;
  }

  return {
    totalProjects,
    statusCounts,
    priorityCounts,
    overallProgress: Math.round(progressAgg._avg.progress ?? 0),
    budgetPlanned: budgetAgg._sum.budgetPlanned
      ? Number(budgetAgg._sum.budgetPlanned)
      : 0,
    budgetActual: budgetAgg._sum.budgetActual
      ? Number(budgetAgg._sum.budgetActual)
      : 0,
    tasksOverdue,
    tasksDueSoon,
    blockedProjects,
    dueSoonTasks,
    recentActivity,
    topRisks,
    upcomingMilestones,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
