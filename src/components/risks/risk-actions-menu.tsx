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
import { RiskFormDialog } from "./risk-form-dialog";
import { deleteRiskAction } from "@/modules/risks/actions";
import type { RiskFormValues } from "@/modules/risks/form-values";
import type { Option } from "@/modules/projects/form-values";

export function RiskActionsMenu({
  id,
  projectId,
  title,
  values,
  projects,
  users,
}: {
  id: string;
  projectId: string;
  title: string;
  values: RiskFormValues;
  projects: Option[];
  users: Option[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Risk actions">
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
        <RiskFormDialog
          mode="edit"
          riskId={id}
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
          title="Delete risk"
          description={`Delete risk “${title}”?`}
          confirmLabel="Delete"
          action={deleteRiskAction.bind(null, id, projectId)}
        />
      )}
    </>
  );
}
