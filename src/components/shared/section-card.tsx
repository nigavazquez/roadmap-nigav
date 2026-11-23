import { cn } from "@/lib/utils";

/**
 * Recuadro con encabezado, para separar los bloques de contenido de una vista.
 *
 * Existe para que descripción, criterios y ficha de datos usen el mismo marco:
 * un modal con bloques de texto sueltos separados por líneas se lee como una
 * lista de párrafos, no como una ficha.
 *
 * `aside` va a la derecha del título — sirve para contadores del tipo
 * "3/8 cumplidos" sin romper la alineación del encabezado.
 */
export function SectionCard({
  title,
  aside,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-lg border border-border", className)}>
      <header className="flex items-baseline justify-between gap-3 border-b border-border bg-muted/30 px-3 py-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h4>
        {aside}
      </header>
      <div className={cn("px-3 py-3", bodyClassName)}>{children}</div>
    </section>
  );
}
