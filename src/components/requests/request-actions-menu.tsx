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
import { RequestFormDialog } from "./request-form-dialog";
import { deleteAdHocAction } from "@/modules/requests/actions";
import type { AdHocFormValues } from "@/modules/requests/form-values";
import type { Option } from "@/modules/projects/form-values";

export function RequestActionsMenu({
  id,
  values,
  projects,
  users,
}: {
  id: string;
  values: AdHocFormValues;
  projects: Option[];
  users: Option[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Request actions">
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
        <RequestFormDialog
          mode="edit"
          requestId={id}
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
          title="Delete request"
          description="Remove this urgent request from the record?"
          confirmLabel="Delete"
          action={deleteAdHocAction.bind(null, id)}
        />
      )}
    </>
  );
}
