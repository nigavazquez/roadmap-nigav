/**
 * Quién ve Flow —la vista de ramas y el mapa de los proyectos—.
 *
 * Por ahora es de Plataforma: es el equipo que trabaja con agentes en paralelo y
 * para el que se diseñó, y conviene que lo pruebe antes de ofrecérselo al resto.
 * Product, con su proceso lineal de etapas, sigue con el Gantt.
 *
 * La regla mira la tribu del squad **propio** de la persona, no el alcance: un
 * administrador tiene alcance total pero su tribu sale nula, así que por alcance
 * quedaría afuera aunque su squad sea de Plataforma. Los administradores entran
 * igual, porque ya ven toda el área.
 *
 * Para abrirlo a otra tribu alcanza con sumarla a `FLOW_TRIBES`.
 *
 * Edge-safe: sin Prisma ni `server-only`. La consulta vive en `flow-access-server.ts`.
 */
export const FLOW_TRIBES: readonly string[] = ["Platforms"];

export function canSeeFlow(user: { role?: string | null; tribes: readonly string[] }): boolean {
  if (user.role === "ADMIN") return true;
  return user.tribes.some((t) => FLOW_TRIBES.includes(t));
}
