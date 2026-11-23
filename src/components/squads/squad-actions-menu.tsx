"use client";

import { useState } from "react";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SquadFormDialog } from "./squad-form-dialog";
import { deleteSquadAction } from "@/modules/squads/actions";
import type { SquadFormValues } from "@/modules/squads/form-values";

export function SquadActionsMenu({
  id,
  name,
  values,
}: {
  id: string;
  name: string;
  values: SquadFormValues;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Squad actions">
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => setDeleteOpen(true)}
            className="text-[var(--sem-red)]"
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {editOpen && (
        <SquadFormDialog
          mode="edit"
          squadId={id}
          defaultValues={values}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}

      {deleteOpen && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={`Delete squad "${name}"?`}
          description="This is reversible (soft delete), but the squad will not be able to hold roadmaps."
          confirmLabel="Delete"
          action={deleteSquadAction.bind(null, id)}
        />
      )}
    </>
  );
}
