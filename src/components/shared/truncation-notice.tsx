import { Info } from "lucide-react";
import { VIEW_LIMIT } from "@/lib/limits";

/**
 * Aviso de que la vista llegó a su techo.
 *
 * Va arriba de lo que recorta, no al pie: quien mira un tablero incompleto
 * tiene que enterarse antes de sacar una conclusión de él, no después de
 * bajar hasta el final.
 */
export function TruncationNotice({ what }: { what: string }) {
  return (
    <div className="mb-3 flex items-start gap-2 rounded-md border border-[var(--tone-warning-bd)] bg-[var(--tone-warning-bg)] px-3 py-2 text-sm text-[var(--tone-warning-fg)]">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        Showing {VIEW_LIMIT} {what} and there may be more. Narrow it down with the filters
        —roadmap, project or sprint— to see the full set.
      </p>
    </div>
  );
}
