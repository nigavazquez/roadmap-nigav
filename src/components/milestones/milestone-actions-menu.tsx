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
import { MilestoneFormDialog } from "./milestone-form-dialog";
import { deleteMilestoneAction } from "@/modules/milestones/actions";
import type { MilestoneFormValues } from "@/modules/milestones/form-values";
import type { Option } from "@/modules/projects/form-values";

export function MilestoneActionsMenu({
  id,
  projectId,
  name,
  values,
  projects,
  users,
}: {
  id: string;
  projectId: string;
  name: string;
  values: MilestoneFormValues;
  projects: Option[];
  users: Option[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Milestone actions">
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDeleteOpen(true)} className="text-[var(--sem-red)]">
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {editOpen && (
        <MilestoneFormDialog
          mode="edit"
          milestoneId={id}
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
          title="Delete milestone"
          description={`Delete milestone “${name}” and its deliverables?`}
          confirmLabel="Delete"
          action={deleteMilestoneAction.bind(null, id, projectId)}
        />
      )}
    </>
  );
}
