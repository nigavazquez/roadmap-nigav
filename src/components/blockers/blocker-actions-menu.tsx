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
import { BlockerFormDialog } from "./blocker-form-dialog";
import { deleteBlockerAction } from "@/modules/blockers/actions";
import type { BlockerFormValues } from "@/modules/blockers/form-values";
import type { Option } from "@/modules/projects/form-values";

export function BlockerActionsMenu({
  id,
  projectId,
  values,
  projects,
  users,
}: {
  id: string;
  projectId: string;
  values: BlockerFormValues;
  projects: Option[];
  users: Option[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Blocker actions">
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
        <BlockerFormDialog
          mode="edit"
          blockerId={id}
          projectIdForUpdate={projectId}
          defaultValues={values}
          projects={projects}
          users={users}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
      {deleteOpen && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete blocker"
          description="Delete this blocker?"
          confirmLabel="Delete"
          action={deleteBlockerAction.bind(null, id, projectId)}
        />
      )}
    </>
  );
}
