"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectFormDialog } from "./project-form-dialog";
import {
  emptyProjectFormValues,
  type ProjectFormOptions,
} from "@/modules/projects/form-values";

export function CreateProjectButton({
  options,
  defaultRoadmapId = "",
}: {
  options: ProjectFormOptions;
  defaultRoadmapId?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={options.roadmaps.length === 0}>
        <Plus />
        New project
      </Button>
      {open && (
        <ProjectFormDialog
          mode="create"
          defaultValues={emptyProjectFormValues(defaultRoadmapId)}
          options={options}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
