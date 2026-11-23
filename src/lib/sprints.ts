import { formatDateRange } from "@/lib/dates";

/**
 * Etiqueta de un sprint en una lista de opciones.
 *
 * Van las fechas al lado del nombre porque "Sprint 17" no le dice nada a nadie
 * salvo a quien se acuerde el calendario de memoria: lo que se quiere saber al
 * elegir es qué quincena se está mirando.
 */
export function sprintOptionLabel(
  sprint: {
    name: string;
    startDate: Date | string | null;
    endDate: Date | string | null;
    isCurrent?: boolean;
  },
  /** Sólo para poder fijarlo en los tests: decide si el año se dice o se calla. */
  now: Date = new Date()
): string {
  const range = formatDateRange(sprint.startDate, sprint.endDate, now);
  return [sprint.name, range && `· ${range}`, sprint.isCurrent && "(current)"]
    .filter(Boolean)
    .join(" ");
}
