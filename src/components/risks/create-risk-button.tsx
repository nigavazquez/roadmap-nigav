"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RiskFormDialog } from "./risk-form-dialog";
import { emptyRiskFormValues } from "@/modules/risks/form-values";
import type { Option } from "@/modules/projects/form-values";

export function CreateRiskButton({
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
        New risk
      </Button>
      {open && (
        <RiskFormDialog
          mode="create"
          defaultValues={emptyRiskFormValues()}
          projects={projects}
          users={users}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
