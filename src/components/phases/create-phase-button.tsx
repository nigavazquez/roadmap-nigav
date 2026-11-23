"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhaseFormDialog } from "./phase-form-dialog";
import { emptyPhaseFormValues } from "@/modules/phases/form-values";

export function CreatePhaseButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Plus />
        New phase
      </Button>
      {open && (
        <PhaseFormDialog
          mode="create"
          projectId={projectId}
          defaultValues={emptyPhaseFormValues()}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
