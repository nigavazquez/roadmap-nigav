import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/config/enums";

const TONE_CLASS: Record<Tone, string> = {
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

export interface BadgeProps extends ComponentProps<"span"> {
  tone?: Tone;
}

export function Badge({ className, tone = "neutral", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASS[tone],
        className
      )}
      {...props}
    />
  );
}
