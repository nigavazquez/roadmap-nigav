"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Columns3, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { setWishlistColumns } from "@/modules/wishlist/column-actions";
import {
  ALL_COLUMNS,
  DEFAULT_COLUMNS,
  FIXED_COLUMNS,
  WISHLIST_COLUMNS,
  type WishlistColumn,
} from "@/modules/wishlist/columns";

/**
 * Elegir qué columnas se ven.
 *
 * La elección se guarda en una cookie y no en el estado del componente: la tabla
 * la arma el servidor, y así sobrevive a recargar, a navegar y a volver mañana.
 */
export function ColumnPicker({ selected }: { selected: WishlistColumn[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cols, setCols] = useState<WishlistColumn[]>(selected);

  const toggle = (col: WishlistColumn) => {
    if (FIXED_COLUMNS.includes(col)) return;
    const next = cols.includes(col)
      ? cols.filter((c) => c !== col)
      : [...cols, col];
    setCols(next);
    startTransition(async () => {
      await setWishlistColumns(next);
      router.refresh();
    });
  };

  const reset = () => {
    setCols(DEFAULT_COLUMNS);
    startTransition(async () => {
      await setWishlistColumns(DEFAULT_COLUMNS);
      router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={pending}>
          <Columns3 /> Columns{" "}
          <span className="tabular-nums text-muted-foreground">
            {cols.length}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-96 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Shown even when empty
        </DropdownMenuLabel>
        {ALL_COLUMNS.map((col) => {
          const on = cols.includes(col);
          const fija = FIXED_COLUMNS.includes(col);
          return (
            <DropdownMenuItem
              key={col}
              onSelect={(e) => {
                e.preventDefault();
                toggle(col);
              }}
              className={fija ? "opacity-60" : undefined}
            >
              <span className="flex w-4 justify-center">
                {on && <Check className="size-3.5" aria-hidden />}
              </span>
              {WISHLIST_COLUMNS[col]}
              {fija && (
                <span className="ml-auto text-2xs text-muted-foreground">
                  fixed
                </span>
              )}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            reset();
          }}
        >
          <span className="w-4" />
          Back to the defaults
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
