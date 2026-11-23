"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { initialActionState } from "@/lib/action-state";
import { recomputeDerivedAction } from "@/modules/maintenance/actions";
import { useActionToast } from "@/components/ui/toast";

/**
 * Vuelve a calcular lo que está guardado.
 *
 * El resultado se muestra al lado y no se guarda: es una operación que se corre
 * después de un arreglo de fórmula, no algo que haya que consultar después.
 */
export function RecomputeDerived({ canManage }: { canManage: boolean }) {
  const [state, action, pending] = useActionState(
    recomputeDerivedAction,
    initialActionState
  );
  useActionToast(state);

  if (!canManage) return null;

  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="outline" disabled={pending}>
        <RefreshCw className={pending ? "animate-spin" : undefined} />
        {pending ? "Recomputing…" : "Recompute now"}
      </Button>
      {state.message && (
        <p
          className={
            state.ok
              ? "text-sm text-muted-foreground"
              : "rounded-md border tone-danger px-3 py-1.5 text-sm"
          }
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
