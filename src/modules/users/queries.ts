import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * Usuarios activos (para asignar responsables y equipos).
 *
 * Viene con `squadId` porque los selectores de persona muestran primero a los
 * del squad del roadmap y dejan al resto detrás de la búsqueda.
 */
export async function listActiveUsers() {
  return prisma.user.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, email: true, image: true, squadId: true },
  });
}

export type UserOption = Awaited<ReturnType<typeof listActiveUsers>>[number];

/**
 * Squads a los que se puede asignar a una persona.
 *
 * Sólo los vigentes: ofrecer uno dado de baja sería ofrecer un lugar del que la
 * persona no va a aparecer en ningún selector.
 */
export async function listAssignableSquads() {
  return prisma.squad.findMany({
    where: { isActive: true, deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export type AssignableSquad = Awaited<
  ReturnType<typeof listAssignableSquads>
>[number];

/** Todos los usuarios (incluye inactivos) para administración. */
export async function listAllUsers() {
  return prisma.user.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }, { email: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      isActive: true,
      createdAt: true,
      /*
        El squad se trae con su estado, no sólo con su nombre. Alguien puede
        seguir apuntando a uno dado de baja —el padrón no se limpia solo—, y esa
        fila tiene que verse como lo que es en vez de mostrarse igual que las
        demás o desaparecer sin decir nada.
      */
      squad: {
        select: { id: true, name: true, isActive: true, deletedAt: true },
      },
      // accounts === 0 ⇒ fue pre-cargado por un admin y todavía no inició sesión.
      _count: { select: { memberships: true, accounts: true } },
    },
  });
}

/** Proyectos disponibles para asignar al invitar/pre-registrar un usuario. */
export async function listProjectOptionsForInvite() {
  return prisma.project.findMany({
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      roadmap: { select: { name: true, quarter: true, year: true } },
    },
  });
}

export type InviteProjectOption = Awaited<
  ReturnType<typeof listProjectOptionsForInvite>
>[number];

/** Usuarios activos como opciones (para selects de responsable/líder). */
export async function listUserOptions() {
  return prisma.user.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, email: true },
  });
}

// ---------------------------------------------------------------------------
// Inventario de la baja
// ---------------------------------------------------------------------------

/**
 * Qué clase de cosa quedó sin dueño. El tipo se usa para agrupar en el diálogo
 * y para saber, del otro lado, qué tabla tocar al aplicar el plan.
 */
export type OrphanKind =
  | "project"
  | "roadmap"
  | "task"
  | "blocker"
  | "kpi";

export interface OrphanItem {
  kind: OrphanKind;
  id: string;
  /** Cómo se llama la cosa. */
  label: string;
  /** Dónde vive, para poder distinguir dos tareas con el mismo título. */
  context: string | null;
}

/**
 * Lo que se resuelve sin preguntar. Van los conteos y no los ítems: el diálogo
 * los cuenta, no los ofrece, porque no hay nada que elegir.
 */
export interface AutoResolved {
  credentials: number;
  capacities: number;
  memberships: number;
}

export interface OrphanWork {
  items: OrphanItem[];
  auto: AutoResolved;
  /**
   * Huella del inventario. Se manda con el plan y se vuelve a calcular al
   * aplicarlo: si no coincide es que el trabajo de la persona cambió mientras
   * el diálogo estaba abierto, y aplicar el plan viejo movería cosas que quien
   * lo armó nunca vio.
   */
  fingerprint: string;
}

/**
 * Las tablas que el inventario consulta. Se recibe el cliente en vez de tomar
 * el global para poder recalcular la huella **dentro** de la transacción que
 * aplica la baja: si la lectura quedara afuera, entre comprobar y escribir hay
 * una ventana, y es justo la ventana que la comprobación viene a cerrar.
 */
export type OrphanDb = Pick<
  typeof prisma,
  | "project"
  | "roadmap"
  | "taskAssignee"
  | "blocker"
  | "kpi"
  | "mcpCredential"
  | "sprintCapacity"
  | "projectMember"
>;

/** Una tarea sigue siendo trabajo de alguien salvo que haya terminado. */
const CLOSED_TASK_STATUSES = ["COMPLETED", "CANCELLED"] as const;

function fingerprintOf(items: OrphanItem[], auto: AutoResolved): string {
  /*
    Se ordena antes de hashear: el orden en que vuelven las consultas no es
    parte del inventario, y sin ordenar dos lecturas del mismo estado darían
    huellas distintas.
  */
  const payload = [
    ...items.map((i) => `${i.kind}:${i.id}`).sort(),
    `auto:${auto.credentials},${auto.capacities},${auto.memberships}`,
  ].join("|");
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

/**
 * El trabajo vigente que quedaría sin dueño si se diera de baja a esta persona.
 *
 * Trae lo **vigente**, no todo lo que tocó alguna vez: alguien con dos años en
 * la casa figura en cientos de tareas cerradas, y un diálogo que las liste es un
 * diálogo que nadie lee. El corte es lo que alguien va a tener que seguir la
 * semana que viene.
 *
 * `Blocker.ownerId` y `Kpi.ownerId` guardan personas sin ser claves foráneas.
 * Entran igual: que la base no lo declare no los hace menos huérfanos.
 */
export async function listOrphanWorkFor(
  userId: string,
  db: OrphanDb = prisma
): Promise<OrphanWork> {
  const openSprints = { endDate: { gte: new Date() } };

  const [
    projects,
    roadmaps,
    assignments,
    blockers,
    kpis,
    credentials,
    capacities,
    memberships,
  ] = await Promise.all([
    db.project.findMany({
      where: { ownerId: userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, roadmap: { select: { name: true } } },
    }),
    db.roadmap.findMany({
      where: { ownerId: userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, year: true },
    }),
    /*
      El borrado lógico no se hereda por relación: el middleware lo inyecta en
      las lecturas del propio modelo y en las relaciones a-muchos que trae, no
      en un `where` que filtra por una relación a-uno. Acá se consulta
      `TaskAssignee`, que no tiene `deletedAt`, así que la tarea eliminada hay
      que excluirla a mano o el inventario ofrecería reasignar trabajo borrado.
    */
    db.taskAssignee.findMany({
      where: {
        userId,
        task: {
          deletedAt: null,
          status: { notIn: [...CLOSED_TASK_STATUSES] },
        },
      },
      select: {
        task: {
          select: {
            id: true,
            code: true,
            title: true,
            project: { select: { name: true } },
          },
        },
      },
    }),
    db.blocker.findMany({
      where: { ownerId: userId, status: { not: "RESOLVED" } },
      orderBy: { detectedAt: "desc" },
      select: {
        id: true,
        description: true,
        project: { select: { name: true } },
      },
    }),
    db.kpi.findMany({
      where: { ownerId: userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, project: { select: { name: true } } },
    }),
    db.mcpCredential.count({ where: { userId } }),
    db.sprintCapacity.count({
      where: { userId, sprint: openSprints },
    }),
    db.projectMember.count({ where: { userId } }),
  ]);

  const items: OrphanItem[] = [
    ...projects.map((p) => ({
      kind: "project" as const,
      id: p.id,
      label: p.name,
      context: p.roadmap?.name ?? null,
    })),
    ...roadmaps.map((r) => ({
      kind: "roadmap" as const,
      id: r.id,
      label: r.name,
      context: String(r.year),
    })),
    ...assignments.map((a) => ({
      kind: "task" as const,
      id: a.task.id,
      label: a.task.code ? `${a.task.code} · ${a.task.title}` : a.task.title,
      context: a.task.project.name,
    })),
    ...blockers.map((b) => ({
      kind: "blocker" as const,
      id: b.id,
      label: b.description,
      context: b.project?.name ?? null,
    })),
    ...kpis.map((k) => ({
      kind: "kpi" as const,
      id: k.id,
      label: k.name,
      context: k.project?.name ?? null,
    })),
  ];

  const auto: AutoResolved = { credentials, capacities, memberships };
  return { items, auto, fingerprint: fingerprintOf(items, auto) };
}

/**
 * La huella del inventario actual, para contrastarla con la que trae un plan.
 * Se expone aparte porque al aplicar sólo interesa el hash, no los ítems.
 */
export async function orphanWorkFingerprint(
  userId: string,
  db: OrphanDb = prisma
): Promise<string> {
  return (await listOrphanWorkFor(userId, db)).fingerprint;
}
