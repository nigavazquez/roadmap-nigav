import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  ROADMAP_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "@/config/enums";
import { formatDate } from "@/lib/dates";

/**
 * Cómo se nombra cada entidad.
 *
 * Acá vivía además el género de cada una, porque en español estos textos se
 * arman con artículo —"un", "del", "el"— y `tarea` es femenina: sin eso decía
 * "comentó en un tarea". Con la interfaz en inglés el artículo no tiene género,
 * así que la maquinaria entera sobra y se fue: dejarla sería arrastrar una
 * regla que ya no decide nada.
 */
const ENTITIES: Record<string, { label: string }> = {
  Roadmap: { label: "roadmap" },
  Project: { label: "project" },
  Task: { label: "task" },
  Risk: { label: "risk" },
  Blocker: { label: "blocker" },
  Milestone: { label: "milestone" },
  Comment: { label: "comment" },
  User: { label: "user" },
};

function entityWords(entityType: string) {
  const e = ENTITIES[entityType] ?? { label: entityType.toLowerCase() };
  return {
    /** "a project" */
    un: `a ${e.label}`,
    /** "of the project" */
    del: `of the ${e.label}`,
    /** "the project" */
    el: `the ${e.label}`,
  };
}

const FIELD_LABELS: Record<string, string> = {
  name: "the name",
  title: "the title",
  status: "the status",
  priority: "the priority",
  progress: "the progress",
  budgetPlanned: "the estimated budget",
  budgetActual: "the spent budget",
  member: "the team",
  tags: "the tags",
  key: "the key",
  baja: "the deactivation",
};

const MERGED_STATUS: Record<string, string> = {
  ...ROADMAP_STATUS_LABELS,
  ...PROJECT_STATUS_LABELS,
  ...TASK_STATUS_LABELS,
};

const DATE_FIELDS = new Set([
  "startDate",
  "endDate",
  "dueDate",
  "plannedStart",
  "plannedEnd",
  "actualStart",
  "actualEnd",
  "targetDate",
]);

export interface ActivityEntry {
  action: string;
  entityType: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  actor: { name: string | null; email: string } | null;
  /**
   * Día en que el hecho ocurrió, si quien lo registró lo declaró. Nulo —el caso
   * normal— significa que ocurrió cuando se registró.
   */
  occurredOn?: Date | string | null;
}

/**
 * Quién hizo el cambio.
 *
 * Sin actor dice "A process" y no "Sistema": las entradas sin persona detrás
 * las dejan scripts —el backfill de squads, un importador— y llamarlas "Sistema"
 * sugiere un componente de la aplicación en vez de algo que alguien corrió a
 * mano. La diferencia importa justo cuando uno revisa por qué figura un cambio
 * que no recuerda haber hecho.
 */
function actorName(a: ActivityEntry): string {
  return a.actor?.name ?? a.actor?.email ?? "A process";
}

function translateValue(field: string | null, value: string | null): string {
  if (!value) return "—";
  if (field === "status") return MERGED_STATUS[value] ?? value;
  if (field === "priority") return PRIORITY_LABELS[value as never] ?? value;
  if (field && DATE_FIELDS.has(field)) return formatDate(value);
  return value;
}

/** " (happened on 07/09/2026)", o vacío si el hecho no declaró su día. */
function happenedOn(a: ActivityEntry): string {
  return a.occurredOn ? ` (happened on ${formatDate(a.occurredOn as Date)})` : "";
}

/** Devuelve una descripción legible de una entrada de auditoría. */
export function describeActivity(a: ActivityEntry): string {
  const who = actorName(a);
  const e = entityWords(a.entityType);

  switch (a.action) {
    case "CREATE":
      return `${who} created ${e.un}${a.newValue ? `: “${a.newValue}”` : ""}`;
    case "DELETE":
      return `${who} deleted ${e.un}${a.oldValue ? `: “${a.oldValue}”` : ""}`;
    case "RESTORE":
      return `${who} restored ${e.un}`;
    case "STATUS_CHANGE":
      /*
        El día del hecho se dice sólo cuando se declaró. Sin esa aclaración, una
        etapa cargada semanas más tarde se leería como si hubiera cambiado hoy,
        que es exactamente la confusión que el campo viene a evitar. Cuando no
        se declaró, la entrada queda como siempre: una sola fecha, la del
        registro, sin insinuar una demora que no hubo.
      */
      return `${who} changed the status ${e.del}: ${translateValue("status", a.oldValue)} → ${translateValue("status", a.newValue)}${happenedOn(a)}`;
    case "OWNER_CHANGE":
      return `${who} changed the owner ${e.del}`;
    case "DATE_CHANGE":
      return `${who} changed ${a.field ? (FIELD_LABELS[a.field] ?? a.field) : "a date"} ${e.del}`;
    case "COMMENT":
      /*
        La bitácora del asistente también entra por acá, y decir que "comentó"
        la confundiría con la conversación, que es la otra solapa. Se distingue
        por el campo, que es lo que el servicio deja marcado al escribirla.
      */
      return a.field === "bitacora"
        ? `${who} logged a note ${e.del}`
        : `${who} commented on ${e.un}`;
    case "UPDATE":
      if (a.field === "member") return `${who} updated the team ${e.del}`;
      /*
        La baja de una persona se registra como un solo evento con el resumen de
        lo que se movió, y no como una reasignación por cosa. `oldValue` trae a
        quién se dio de baja y `newValue`, cuántos ítems cambiaron de manos.
      */
      if (a.field === "baja") {
        const n = Number(a.newValue ?? 0);
        const quien = a.oldValue ?? "someone";
        return n > 0
          ? `${who} deactivated ${quien} and reassigned their work (${n} ${n === 1 ? "item" : "items"})`
          : `${who} deactivated ${quien}, who had no pending work`;
      }
      return `${who} updated ${a.field ? (FIELD_LABELS[a.field] ?? a.field) : e.el}`;
    default:
      return `${who} modified ${e.un}`;
  }
}
