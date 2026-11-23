"use client";

import { useState } from "react";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { RoadmapFormDialog } from "./roadmap-form-dialog";
import { deleteRoadmapAction } from "@/modules/roadmaps/actions";
import type { RoadmapFormValues } from "@/modules/roadmaps/form-values";

export function RoadmapActionsMenu({
  id,
  name,
  values,
  squadOptions,
}: {
  id: string;
  name: string;
  values: RoadmapFormValues;
  squadOptions: { id: string; name: string }[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Roadmap actions">
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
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
        <RoadmapFormDialog
          mode="edit"
          roadmapId={id}
          defaultValues={values}
          squadOptions={squadOptions}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}

      {deleteOpen && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete roadmap"
          description={`Are you sure you want to delete “${name}”? It gets hidden from the system (soft delete) and can be recovered from the database if needed.`}
          confirmLabel="Delete"
          action={deleteRoadmapAction.bind(null, id)}
        />
      )}
    </>
  );
}
