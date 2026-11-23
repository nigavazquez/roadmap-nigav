import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export interface WorkCardMeta {
  icon: LucideIcon;
  /** Texto del dato. Si falta, el dato no se dibuja. */
  text: ReactNode;
  /** Título accesible del dato, cuando el ícono solo no alcanza. */
  title?: string;
}

/**
 * Tarjeta de una unidad de trabajo: sirve para un roadmap y para un proyecto.
 *
 * Existe porque las dos pantallas tenían la misma tarjeta escrita dos veces y
 * habían divergido justo en el pie —una la resolvía como lista vertical y la
 * otra como fila horizontal—, así que al pasar de roadmaps a proyectos cambiaba
 * el vocabulario visual sin que hubiera ninguna diferencia real que lo
 * justificara. Ahora la diferencia entre las dos pantallas es qué datos
 * muestran, que es lo único que de verdad las diferencia.
 *
 * El orden es siempre el mismo y es deliberado: primero en qué estado está,
 * después cómo se llama, después de qué cuelga, después cuánto avanzó, y al
 * final los datos de apoyo. Es el orden en que se lee una tarjeta cuando se
 * está barriendo una grilla con la vista.
 */
export function WorkCard({
  badges,
  title,
  href,
  subtitle,
  actions,
  progress,
  meta,
}: {
  badges?: ReactNode;
  title: string;
  href: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  progress: number;
  meta?: WorkCardMeta[];
}) {
  const visibles = (meta ?? []).filter((m) => m.text != null && m.text !== "");

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {badges && (
            <div className="mb-1 flex flex-wrap items-center gap-1.5">{badges}</div>
          )}
          <Link
            href={href}
            className="line-clamp-2 text-base font-semibold hover:text-primary hover:underline"
          >
            {title}
          </Link>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {actions}
      </div>

      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Progress</span>
          <span className="font-medium tabular-nums">{progress}%</span>
        </div>
        <Progress value={progress} />
      </div>

      {visibles.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {visibles.map((m, i) => (
            <span key={i} className="inline-flex items-center gap-1" title={m.title}>
              <m.icon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{m.text}</span>
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}
