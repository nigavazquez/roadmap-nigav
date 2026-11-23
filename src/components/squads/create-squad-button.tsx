"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SquadFormDialog } from "./squad-form-dialog";
import { emptySquadFormValues } from "@/modules/squads/form-values";

export function CreateSquadButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        New squad
      </Button>
      {open && (
        <SquadFormDialog
          mode="create"
          defaultValues={emptySquadFormValues()}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
