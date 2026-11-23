import { Hammer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "./empty-state";

export function ComingSoon({
  title,
  description,
  phase,
}: {
  title: string;
  description?: string;
  phase?: string;
}) {
  return (
    <EmptyState
      icon={Hammer}
      title={title}
      description={
        description ??
        "This module is part of the product roadmap and will be enabled in a future phase."
      }
      action={phase ? <Badge tone="info">{phase}</Badge> : undefined}
    />
  );
}
