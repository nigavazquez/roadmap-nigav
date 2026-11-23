import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Combina clases de Tailwind resolviendo conflictos (patrón shadcn). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Formatea un número como moneda (ARS por defecto). */
/**
 * Idioma con el que se formatean fechas, números y moneda.
 *
 * `en-GB` y no `en-US`: la interfaz pasó a inglés, pero la fecha día-primero es
 * la que el área lee sin traducir mentalmente. Vive acá y no repetido en cada
 * llamada porque es justo el dato que se cambia en dos lugares y se olvida en
 * el tercero —que es como estaba—.
 */
export const LOCALE = "en-GB";

export function formatCurrency(
  value: number | null | undefined,
  currency = "ARS"
): string {
  if (value == null) return "—";
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

/** Formatea horas de trabajo. Devuelve "—" cuando no hay dato cargado. */
export function formatHours(value: number | null | undefined): string {
  if (value == null) return "—";
  return `${new Intl.NumberFormat(LOCALE, {
    maximumFractionDigits: value % 1 === 0 ? 0 : 1,
  }).format(value)} h`;
}

/** Acota un porcentaje al rango 0-100. */
export function clampPercent(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}
