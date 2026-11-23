import { cn } from "@/lib/utils";
import { SEMAPHORE_LABELS, type SemaphoreName } from "@/config/enums";

const SEMAPHORE_COLOR: Record<SemaphoreName, string> = {
  GREEN: "var(--sem-green)",
  YELLOW: "var(--sem-yellow)",
  RED: "var(--sem-red)",
};

export function Semaphore({
  value,
  showLabel = false,
  labels = SEMAPHORE_LABELS,
  className,
}: {
  value: SemaphoreName;
  showLabel?: boolean;
  /** Otro vocabulario para el mismo color: el de los KPIs no sirve para todo. */
  labels?: Record<SemaphoreName, string>;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span
        className="size-2.5 rounded-full ring-2 ring-offset-1 ring-offset-background"
        style={{
          backgroundColor: SEMAPHORE_COLOR[value],
          // ring del mismo color con opacidad
          boxShadow: `0 0 0 2px color-mix(in srgb, ${SEMAPHORE_COLOR[value]} 30%, transparent)`,
        }}
        aria-hidden
      />
      {showLabel && (
        <span className="text-xs text-muted-foreground">
          {labels[value]}
        </span>
      )}
    </span>
  );
}
