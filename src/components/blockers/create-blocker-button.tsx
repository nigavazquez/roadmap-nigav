"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BlockerFormDialog } from "./blocker-form-dialog";
import { emptyBlockerFormValues } from "@/modules/blockers/form-values";
import type { Option } from "@/modules/projects/form-values";

export function CreateBlockerButton({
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
        New blocker
      </Button>
      {open && (
        <BlockerFormDialog
          mode="create"
          defaultValues={emptyBlockerFormValues()}
          projects={projects}
          users={users}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
