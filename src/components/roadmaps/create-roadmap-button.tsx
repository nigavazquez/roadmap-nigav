"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoadmapFormDialog } from "./roadmap-form-dialog";
import { emptyRoadmapFormValues } from "@/modules/roadmaps/form-values";

export function CreateRoadmapButton({
  squadOptions,
}: {
  squadOptions: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        New roadmap
      </Button>
      {open && (
        <RoadmapFormDialog
          mode="create"
          defaultValues={emptyRoadmapFormValues()}
          squadOptions={squadOptions}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
