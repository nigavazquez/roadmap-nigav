"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KpiFormDialog } from "./kpi-form-dialog";
import { emptyKpiFormValues } from "@/modules/kpis/form-values";
import type { Option } from "@/modules/projects/form-values";

export function CreateKpiButton({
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
        New indicator
      </Button>
      {open && (
        <KpiFormDialog
          mode="create"
          defaultValues={emptyKpiFormValues()}
          projects={projects}
          users={users}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
