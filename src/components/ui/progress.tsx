import type { ComponentProps } from "react";
import { cn, clampPercent } from "@/lib/utils";

interface ProgressProps extends ComponentProps<"div"> {
  value: number;
  barClassName?: string;
}

export function Progress({
  value,
  className,
  barClassName,
  ...props
}: ProgressProps) {
  const pct = clampPercent(value);
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "h-2 w-full overflow-hidden rounded-full bg-muted",
        className
      )}
      {...props}
    >
      <div
        className={cn(
          "h-full rounded-full bg-primary transition-all",
          barClassName
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
