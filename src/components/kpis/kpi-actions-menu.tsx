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
import { KpiFormDialog } from "./kpi-form-dialog";
import { deleteKpiAction } from "@/modules/kpis/actions";
import type { KpiFormValues } from "@/modules/kpis/form-values";
import type { Option } from "@/modules/projects/form-values";

export function KpiActionsMenu({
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
  values: KpiFormValues;
  projects: Option[];
  users: Option[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Indicator actions">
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
        <KpiFormDialog
          mode="edit"
          kpiId={id}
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
          title="Delete indicator"
          description={`Delete indicator “${name}”?`}
          confirmLabel="Delete"
          action={deleteKpiAction.bind(null, id, projectId)}
        />
      )}
    </>
  );
}
