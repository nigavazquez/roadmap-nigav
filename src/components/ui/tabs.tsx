"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

export interface TabItem {
  value: string;
  label: string;
  /** Contador al lado del rótulo: "Relaciones 3". Se omite si es 0 o falta. */
  count?: number;
  disabled?: boolean;
}

/**
 * Barra de solapas.
 *
 * Se escribe a mano en vez de sumar `@radix-ui/react-tabs` porque lo único que
 * hace falta es el patrón de teclado del tablist, que son veinte renglones: las
 * flechas mueven entre solapas, Inicio/Fin van a los extremos, y sólo la activa
 * queda en el orden de tabulación. El panel lo dibuja quien la usa, así que el
 * contenido de cada solapa puede vivir donde tenga sentido.
 */
export function Tabs({
  items,
  value,
  onValueChange,
  idPrefix,
  className,
}: {
  items: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** Prefijo para ligar cada solapa con su panel vía aria-controls. */
  idPrefix: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const enabled = items.filter((t) => !t.disabled);

  function move(delta: number | "first" | "last") {
    const current = enabled.findIndex((t) => t.value === value);
    let next: number;
    if (delta === "first") next = 0;
    else if (delta === "last") next = enabled.length - 1;
    else next = (current + delta + enabled.length) % enabled.length;

    const target = enabled[next];
    if (!target) return;
    onValueChange(target.value);
    // El foco sigue a la selección: es lo que espera el patrón de tablist con
    // activación automática.
    listRef.current
      ?.querySelector<HTMLButtonElement>(`[data-tab="${target.value}"]`)
      ?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      className={cn("flex items-center gap-1 border-b border-border", className)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
        else if (e.key === "Home") { e.preventDefault(); move("first"); }
        else if (e.key === "End") { e.preventDefault(); move("last"); }
      }}
    >
      {items.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            data-tab={tab.value}
            id={`${idPrefix}-tab-${tab.value}`}
            aria-controls={`${idPrefix}-panel-${tab.value}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => onValueChange(tab.value)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              active
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
              tab.disabled && "cursor-not-allowed opacity-50"
            )}
          >
            {tab.label}
            {tab.count != null && tab.count > 0 && (
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-2xs tabular-nums text-muted-foreground">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Panel de una solapa. Se desmonta cuando no está activa. */
export function TabPanel({
  value,
  active,
  idPrefix,
  className,
  children,
}: {
  value: string;
  active: boolean;
  idPrefix: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (!active) return null;
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${value}`}
      aria-labelledby={`${idPrefix}-tab-${value}`}
      tabIndex={0}
      className={cn("focus-visible:outline-none", className)}
    >
      {children}
    </div>
  );
}
