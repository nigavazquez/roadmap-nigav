"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, EllipsisVertical, Gauge, Pencil, Undo2, XCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";
import {
  clearDispositionAction,
  disposeItemAction,
} from "@/modules/wishlist/actions";
import type { Option, TriageFormValues } from "@/modules/wishlist/form-values";
import { EditItemDialog } from "./edit-dialog";

type Open = null | "edit" | "duplicate" | "discard";

export function WishlistRowActions({
  itemId,
  code,
  triageValues,
  people,
  candidates,
  hasDisposition,
  locked,
  estimating,
}: {
  itemId: string;
  code: string;
  triageValues: TriageFormValues;
  people: Option[];
  candidates: { id: string; code: string; title: string }[];
  hasDisposition: boolean;
  /** Con la carga cerrada no se toca nada: el candado vale también acá. */
  locked: boolean;
  /**
   * Hay una sesión de estimación sin cerrar en este pedido.
   *
   * Cuando la hay, el renglón muestra el atajo en lugar de dejarlo sólo dentro
   * del menú. Quien tiene que estimar no llega al pedido buscando "acciones":
   * llega sabiendo que hay una estimación abierta, y tenía que adivinar que
   * estaba detrás de los tres puntos.
   *
   * Es un booleano y no el estado de la sesión a propósito. Distinguir
   * «votando» de «revelada» acá querría decir pintar el botón de dos colores, y
   * el color solo no comunica; el estado lo dice el tablero, que es donde se
   * actúa sobre él. Acá alcanza con que el botón esté o no esté.
   */
  estimating: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [clearState, clearDisposition] = useActionState(
    clearDispositionAction.bind(null, itemId),
    initialActionState
  );
  useActionToast(clearState);

  useEffect(() => {
    if (clearState.ok) router.refresh();
  }, [clearState.ok, router]);

  return (
    <>
      {/*
        El atajo y el menú comparten la celda, alineados a la derecha: los tres
        puntos caen en la misma posición en todos los renglones, tengan atajo o
        no, y la columna sigue midiendo lo que mide su contenido sin mover las
        columnas de datos.

        Siempre visible, nunca al pasar el mouse: una acción que aparece con el
        hover no existe para quien usa el teclado ni para quien toca la
        pantalla.
      */}
      <div className="flex items-center justify-end gap-1">
        {estimating && (
          <Button asChild variant="outline" size="sm">
            <Link
              href={`/wishlist/${itemId}/estimar`}
              aria-label={`Estimate ${code}`}
            >
              <Gauge aria-hidden /> Estimate
            </Link>
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${code}`}
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <EllipsisVertical className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => setOpen("edit")} disabled={locked}>
              <Pencil /> Edit
            </DropdownMenuItem>

            {/* Estimar no espera a que la ronda cierre: cerrar vuelve inmutable la
                ronda entera, y nadie debería cerrarla para destrabar esto. */}
            <DropdownMenuItem asChild>
              <Link href={`/wishlist/${itemId}/estimar`}>
                <Gauge /> Estimate
              </Link>
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Decision
            </DropdownMenuLabel>

            {hasDisposition ? (
              <form action={clearDisposition}>
                <DropdownMenuItem asChild>
                  <button type="submit" className="w-full text-left">
                    <Undo2 /> Undo the decision
                  </button>
                </DropdownMenuItem>
              </form>
            ) : (
              <>
                <DropdownMenuItem
                  onSelect={() => setOpen("duplicate")}
                  disabled={locked}
                >
                  <Copy /> Mark duplicate
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setOpen("discard")}
                  disabled={locked}
                  className="text-[var(--tone-danger-fg)]"
                >
                  <XCircle /> Discard
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {open === "edit" && (
        <EditItemDialog
          itemId={itemId}
          code={code}
          defaultValues={triageValues}
          people={people}
          open
          onOpenChange={(n) => !n && setOpen(null)}
        />
      )}

      {(open === "duplicate" || open === "discard") && (
        <DisposeDialog
          itemId={itemId}
          code={code}
          mode={open === "duplicate" ? "DUPLICATE" : "DISCARDED"}
          candidates={candidates}
          open
          onOpenChange={(n) => !n && setOpen(null)}
        />
      )}
    </>
  );
}

/** Cada decisión terminal pide su fundamento: de cuál es duplicado, o por qué se descarta. */
function DisposeDialog({
  itemId,
  code,
  mode,
  candidates,
  open,
  onOpenChange,
}: {
  itemId: string;
  code: string;
  mode: "DUPLICATE" | "DISCARDED";
  candidates: { id: string; code: string; title: string }[];
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [state, formAction, pending] = useActionState(
    disposeItemAction.bind(null, itemId),
    initialActionState
  );
  useActionToast(state);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      router.refresh();
    }
  }, [state.ok, onOpenChange, router]);

  const esDuplicado = mode === "DUPLICATE";
  const invalid = esDuplicado ? candidates.length === 0 : reason.trim().length < 10;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form action={formAction} className="flex min-h-0 flex-col">
          <input type="hidden" name="disposition" value={mode} />
          <DialogHeader>
            <DialogTitle>
              {esDuplicado ? `Mark ${code} as duplicate` : `Discard ${code}`}
            </DialogTitle>
            <DialogDescription>
              {esDuplicado
                ? "You have to say which one it duplicates: the spreadsheet marked duplicates without saying, and afterwards nobody knew which was the good one."
                : "You have to say why. A discard with no reason is indistinguishable from an oversight."}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            {esDuplicado ? (
              <Field
                label="Duplicate of"
                htmlFor="duplicateOfId"
                required
                error={state.errors?.duplicateOfId}
              >
                {candidates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    There is no other request in this round it could duplicate.
                  </p>
                ) : (
                  <Select id="duplicateOfId" name="duplicateOfId" required>
                    {candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : (
              <Field
                label="Reason for discarding"
                htmlFor="discardReason"
                required
                error={state.errors?.discardReason}
              >
                <Textarea
                  id="discardReason"
                  name="discardReason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || invalid}>
              {pending ? "Saving…" : esDuplicado ? "Mark duplicate" : "Discard"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
