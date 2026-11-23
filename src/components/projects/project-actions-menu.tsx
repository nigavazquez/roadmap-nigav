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
import { ProjectFormDialog } from "./project-form-dialog";
import { deleteProjectAction } from "@/modules/projects/actions";
import type {
  ProjectFormOptions,
  ProjectFormValues,
} from "@/modules/projects/form-values";

export function ProjectActionsMenu({
  id,
  name,
  values,
  options,
  canDelete,
}: {
  id: string;
  name: string;
  values: ProjectFormValues;
  options: ProjectFormOptions;
  canDelete: boolean;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Project actions">
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          {canDelete && (
            <DropdownMenuItem
              onSelect={() => setDeleteOpen(true)}
              className="text-[var(--sem-red)]"
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {editOpen && (
        <ProjectFormDialog
          mode="edit"
          projectId={id}
          defaultValues={values}
          options={options}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}

      {deleteOpen && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete project"
          description={`Are you sure you want to delete “${name}”? It gets hidden from the system (soft delete) along with its tasks.`}
          confirmLabel="Delete"
          action={deleteProjectAction.bind(null, id)}
        />
      )}
    </>
  );
}
