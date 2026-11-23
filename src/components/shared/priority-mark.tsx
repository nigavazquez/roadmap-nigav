import { cn } from "@/lib/utils";
import { PRIORITY_LABELS, type PriorityName } from "@/config/enums";

/**
 * Prioridad como marca ordinal, no como insignia de color.
 *
 * Antes era un `Badge` con tono `danger` para ALTA, o sea el mismo rojo que
 * BLOQUEADA. Con el 80% de las tareas en ALTA, cuatro de cada cinco filas
 * llevaban una insignia roja permanente: el rojo dejaba de querer decir "mirá
 * esto" justo donde más falta hace, y cuando una tarea sí estaba bloqueada
 * quedaban dos rojos pegados significando cosas distintas.
 *
 * La prioridad es un **orden**, no una categoría, así que se codifica con
 * intensidad y no con matiz: tres marcas que se llenan según el nivel. El color
 * queda reservado para el estado, y sólo CRÍTICA —1 de 83 tareas— se pinta,
 * porque ahí sí es una excepción y no la norma.
 *
 * Son cuatro marcas y no tres para que CRÍTICA y ALTA no dependan del color
 * para distinguirse: en modo compacto el rótulo está oculto, y si las dos
 * llenaran las mismas marcas, quien no distingue el rojo no las separaría.
 * Cada nivel tiene su propia forma.
 */
const LEVEL: Record<PriorityName, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export function PriorityMark({
  value,
  /** Oculta el rótulo y deja sólo las marcas (para filas muy densas). */
  compact = false,
  className,
}: {
  value: PriorityName;
  compact?: boolean;
  className?: string;
}) {
  const level = LEVEL[value];
  const label = PRIORITY_LABELS[value];
  const critical = value === "CRITICAL";

  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs", className)}
      title={`${label} priority`}
    >
      <span className="flex items-center gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn(
              "h-3 w-1 rounded-[1px]",
              i <= level
                ? critical
                  ? "bg-[var(--sem-red)]"
                  : "bg-muted-foreground"
                : "bg-border"
            )}
          />
        ))}
      </span>
      <span
        className={cn(
          compact && "sr-only",
          critical ? "font-medium text-[var(--sem-red)]" : "text-muted-foreground"
        )}
      >
        {label}
      </span>
    </span>
  );
}
