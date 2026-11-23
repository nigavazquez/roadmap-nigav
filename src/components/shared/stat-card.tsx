import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Tone } from "@/config/enums";

const ICON_TONE: Record<Tone, string> = {
  neutral: "tone-neutral",
  info: "tone-info",
  progress: "tone-progress",
  review: "tone-review",
  success: "tone-success",
  warning: "tone-warning",
  danger: "tone-danger",
  critical: "tone-critical",
  cancelled: "tone-cancelled",
};

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: Tone;
  hint?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
          {hint && (
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
          )}
        </div>
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg border",
            ICON_TONE[tone]
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
    </Card>
  );
}
