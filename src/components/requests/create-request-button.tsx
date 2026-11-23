"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RequestFormDialog } from "./request-form-dialog";
import { emptyAdHocFormValues } from "@/modules/requests/form-values";
import type { Option } from "@/modules/projects/form-values";

export function CreateRequestButton({
  projects,
  users,
}: {
  projects: Option[];
  users: Option[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        New request
      </Button>
      {open && (
        <RequestFormDialog
          mode="create"
          defaultValues={emptyAdHocFormValues()}
          projects={projects}
          users={users}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
