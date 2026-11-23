"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { Markdown } from "@/components/shared/markdown";

/**
 * Descripción larga en Markdown, recortada con un botón para desplegarla.
 *
 * Las descripciones de este tablero vienen de Azure DevOps y son de varios
 * párrafos: mostradas enteras empujan las tareas y el resumen fuera de la
 * pantalla, así que al abrir un proyecto se lee prosa en vez de estado.
 *
 * El recorte usa `maxHeight` y no `line-clamp` porque el contenido tiene
 * bloques (párrafos, listas), y `line-clamp` sólo se comporta bien con texto
 * corrido.
 */
export function CollapsibleMarkdown({
  text,
  className,
  collapsedHeight = 72,
  /** Debajo de este largo no vale la pena recortar. */
  threshold = 260,
  mode = "clamp",
  label = "description",
}: {
  text: string;
  className?: string;
  collapsedHeight?: number;
  threshold?: number;
  /**
   * `clamp` recorta y deja ver el arranque; `hidden` no muestra nada hasta que
   * se pide. Sirve donde el texto es contexto y no contenido — la descripción
   * de una fase, por ejemplo, que separa visualmente las tareas de la fase
   * siguiente.
   */
  mode?: "clamp" | "hidden";
  /** Cómo se llama el contenido en el botón: "Ver {label}". */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const long = text.trim().length > threshold;

  if (!text.trim()) return null;
  if (mode === "clamp" && !long) {
    return <Markdown text={text} className={className} />;
  }

  const toggle = (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      {open ? (
        <>
          <ChevronUp className="size-3.5" />
          {mode === "hidden" ? `Ocultar ${label}` : "Ver menos"}
        </>
      ) : (
        <>
          <ChevronDown className="size-3.5" />
          {mode === "hidden" ? `Ver ${label}` : "Show more"}
        </>
      )}
    </button>
  );

  if (mode === "hidden") {
    return (
      <div>
        {toggle}
        {open && <Markdown text={text} className={cn(className, "mt-1")} />}
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <Markdown
          text={text}
          className={cn(className, "overflow-hidden")}
          style={open ? undefined : { maxHeight: collapsedHeight }}
        />
        {!open && (
          // Difuminado en el corte, para que se vea que sigue.
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--background)] to-transparent" />
        )}
      </div>
      <div className="mt-1">{toggle}</div>
    </div>
  );
}
