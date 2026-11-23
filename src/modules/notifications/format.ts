/** Enlace de destino de una notificación según su entidad. */
export function notificationHref(
  entityType: string | null,
  entityId: string | null
): string | null {
  if (!entityType || !entityId) return null;
  switch (entityType) {
    case "Project":
      return `/projects/${entityId}`;
    case "Roadmap":
      return `/roadmaps/${entityId}`;
    default:
      return null;
  }
}
