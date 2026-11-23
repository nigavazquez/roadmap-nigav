"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MilestoneFormDialog } from "./milestone-form-dialog";
import { emptyMilestoneFormValues } from "@/modules/milestones/form-values";
import type { Option } from "@/modules/projects/form-values";

export function CreateMilestoneButton({
  projects,
  users,
}: {
  projects: Option[];
  users: Option[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={projects.length === 0}>
        <Plus />
        New milestone
      </Button>
      {open && (
        <MilestoneFormDialog
          mode="create"
          defaultValues={emptyMilestoneFormValues()}
          projects={projects}
          users={users}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
