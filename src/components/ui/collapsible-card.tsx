import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Una tarjeta que se abre y se cierra.
 *
 * Sobre `<details>` nativo y no con estado de React: funciona sin JavaScript,
 * con teclado y con lector de pantalla, y un enlace con `#id` la abre sola.
 * Cerrada muestra el título y la descripción, que alcanzan para saber si es lo
 * que se busca sin tener que desplegar todo.
 */
export function CollapsibleCard({
  id,
  title,
  description,
  defaultOpen = false,
  children,
  className,
}: {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details
      id={id}
      open={defaultOpen}
      className={cn(
        "group rounded-lg border border-border bg-card text-card-foreground shadow-sm",
        className
      )}
    >
      <summary className="flex cursor-pointer list-none items-start gap-3 rounded-lg p-5 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
        />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-base font-semibold leading-tight">{title}</span>
          {description && (
            <span className="text-sm text-muted-foreground group-open:line-clamp-none line-clamp-1">
              {description}
            </span>
          )}
        </span>
      </summary>
      <div className="p-5 pt-0">{children}</div>
    </details>
  );
}
