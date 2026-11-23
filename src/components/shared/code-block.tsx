"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/**
 * Bloque de código con botón de copiar.
 *
 * Existe para los fragmentos de configuración: se pegan en otro archivo, así
 * que copiarlos a mano de una caja con scroll es justo donde se cuelan los
 * errores.
 */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles no hay nada que hacer: el código está a la
      // vista y se puede seleccionar.
    }
  }

  return (
    <div className="mt-3">
      {label && (
        <p className="mb-1 text-xs font-medium text-muted-foreground">{label}</p>
      )}
      <div className="relative">
        {/* El bloque scrollea solo: un snippet largo no puede empujar la página
            a lo ancho. */}
        <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 pr-12 text-xs leading-relaxed">
          <code className="font-mono">{code}</code>
        </pre>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Copiado" : "Copy to clipboard"}
          className="absolute right-2 top-2 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {copied ? (
            <Check className="size-4 text-[var(--sem-green)]" />
          ) : (
            <Copy className="size-4" />
          )}
        </button>
        {/* El cambio de icono no alcanza para quien no lo ve. */}
        <span role="status" className="sr-only">
          {copied ? "Copied to clipboard" : ""}
        </span>
      </div>
    </div>
  );
}
