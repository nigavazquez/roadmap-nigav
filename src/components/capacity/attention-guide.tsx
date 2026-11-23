"use client";

import { useSyncExternalStore } from "react";
import { ChevronDown, ChevronRight, Info } from "lucide-react";

const STORAGE_KEY = "capacity:attention-guide:collapsed";

const ROWS: Array<[string, string, string]> = [
  ["WIP", "Complex work items in progress per person", "≤ 2 green · 3 amber · > 3 red"],
  [
    "Size S / M / L",
    "Human attention a task needs — S < 1 focus day · M 1–3 days · L > 3 days",
    "L means: split it",
  ],
  [
    "KTLO",
    "Keep-the-lights-on: support, incidents, patches — tracked in real hours",
    "Measured this quarter; reference ≤ 40 % of focus time",
  ],
  [
    "Focus available",
    "Hours of focus per person this sprint, excluding meetings (not support)",
    "Entered by each person or the EM",
  ],
  [
    "Closed",
    "Tasks completed this sprint and days from in progress to done",
    "Watch the trend, not the absolute number",
  ],
];

/** Lee y escribe la preferencia sin romper si el navegador no deja guardar. */
// Respaldo para cuando el navegador no deja guardar: vale mientras dure la página.
let inMemory = false;

function readCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored == null ? inMemory : stored === "1";
  } catch {
    return inMemory;
  }
}

const listeners = new Set<() => void>();

function writeCollapsed(value: boolean) {
  inMemory = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Sin almacenamiento la elección dura hasta recargar.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * Cómo leer la pantalla en modo por atención. Colapsable, y la elección queda en
 * el navegador de cada persona: es una comodidad, no un dato.
 */
export function AttentionGuide() {
  // En el servidor arranca abierto (`() => false`), así no hay diferencia de
  // hidratación; en el cliente manda lo que la persona eligió.
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const toggle = () => writeCollapsed(!collapsed);

  return (
    <section className="rounded-md border border-[var(--tone-info-bd)] bg-[var(--tone-info-bg)] px-4 py-3 text-sm text-[var(--tone-info-fg)]">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        className="flex w-full items-center gap-2 text-left font-medium"
      >
        <Info className="size-4 shrink-0" aria-hidden />
        How to read this page
        {collapsed ? (
          <ChevronRight className="ml-auto size-4" aria-hidden />
        ) : (
          <ChevronDown className="ml-auto size-4" aria-hidden />
        )}
      </button>

      {!collapsed && (
        <div className="mt-3 space-y-3">
          <p>
            This squad works with AI agents in parallel, so execution hours no longer
            measure capacity. What&apos;s limited is <strong>human attention</strong>:
            deciding, reviewing agent output, testing and coordinating.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="py-1 pr-4 font-medium">Metric</th>
                  <th className="py-1 pr-4 font-medium">What it means</th>
                  <th className="py-1 font-medium">Healthy</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([metric, meaning, healthy]) => (
                  <tr key={metric} className="border-t border-[var(--tone-info-bd)] align-top">
                    <td className="py-1.5 pr-4 font-semibold whitespace-nowrap">{metric}</td>
                    <td className="py-1.5 pr-4">{meaning}</td>
                    <td className="py-1.5">{healthy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>If WIP is red or KTLO grows, stop starting new work before adding more.</p>
        </div>
      )}
    </section>
  );
}
