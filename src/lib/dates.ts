import { differenceInCalendarDays, format } from "date-fns";
import { enUS } from "date-fns/locale";
import { formatInTimeZone, toZonedTime } from "date-fns-tz";

/** Zona horaria del negocio (Argentina). Todo se almacena en UTC. */
export const TIMEZONE = "America/Argentina/Buenos_Aires";

/**
 * Offset fijo de Argentina (UTC−3). El país no observa horario de verano desde
 * 2009, por lo que es seguro usarlo para interpretar fechas "solo día".
 */
/** Desfase de Argentina. Lo usan tanto la lectura de fechas como el cálculo
 * de períodos: si no coincidieran, un mismo día podría caer en dos fechas. */
export const AR_OFFSET = "-03:00";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

type DateInput = Date | string | number | null | undefined;

function toDate(value: DateInput): Date | null {
  if (value == null) return null;
  // Una fecha "YYYY-MM-DD" se interpreta como medianoche en horario AR
  // (evita que JS la tome como medianoche UTC y "retroceda" un día).
  if (typeof value === "string" && DATE_ONLY.test(value)) {
    const d = new Date(`${value}T00:00:00${AR_OFFSET}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formatea una fecha en zona horaria AR. Por defecto DD/MM/YYYY. */
export function formatDate(value: DateInput, pattern = "dd/MM/yyyy"): string {
  const d = toDate(value);
  if (!d) return "—";
  return format(toZonedTime(d, TIMEZONE), pattern, { locale: enUS });
}

/** Fecha y hora en zona AR (DD/MM/YYYY HH:mm). */
export function formatDateTime(value: DateInput): string {
  return formatDate(value, "dd/MM/yyyy HH:mm");
}

/** Valor "YYYY-MM-DD" (zona AR) para inputs de tipo date. */
export function toDateInputValue(value: DateInput): string {
  const d = toDate(value);
  if (!d) return "";
  return formatInTimeZone(d, TIMEZONE, "yyyy-MM-dd");
}

/** Convierte "YYYY-MM-DD" a un Date en medianoche horario AR (o null). */
export function fromDateInput(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00${AR_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Días de calendario (en zona AR) entre hoy y una fecha objetivo.
 * Positivo = faltan días; negativo = vencido; 0 = vence hoy.
 */
export function daysUntil(value: DateInput, now: Date = new Date()): number | null {
  const d = toDate(value);
  if (!d) return null;
  return differenceInCalendarDays(
    toZonedTime(d, TIMEZONE),
    toZonedTime(now, TIMEZONE)
  );
}

/**
 * Rango de fechas en corto, para poner al lado del nombre de un sprint.
 *
 * El año se calla cuando el rango entero cae en el año en curso: es lo que se
 * asume, y repetirlo en cada opción de una lista no agrega nada. Un sprint que
 * cruza el 31 de diciembre lleva los dos años, que es justo el caso donde
 * confundirse cuesta caro.
 */
export function formatDateRange(
  start: DateInput,
  end: DateInput,
  now: Date = new Date()
): string {
  const a = toDate(start);
  const b = toDate(end);
  if (!a || !b) return "";

  const from = toZonedTime(a, TIMEZONE);
  const to = toZonedTime(b, TIMEZONE);
  const thisYear = toZonedTime(now, TIMEZONE).getFullYear();

  const sameYear = from.getFullYear() === to.getFullYear();
  const sameMonth = sameYear && from.getMonth() === to.getMonth();
  const showYear = !sameYear || from.getFullYear() !== thisYear;

  const left = sameMonth
    ? format(from, "d", { locale: enUS })
    : format(from, showYear && !sameYear ? "d MMM yyyy" : "d MMM", { locale: enUS });
  const right = format(to, showYear ? "d MMM yyyy" : "d MMM", { locale: enUS });

  return `${left}–${right}`;
}
