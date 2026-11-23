import { Badge } from "@/components/ui/badge";
import type { Tone } from "@/config/enums";

/** Badge genérico para valores de enum: mapea valor → etiqueta ES + tono. */
export function EnumBadge<T extends string>({
  value,
  labels,
  tones,
  className,
}: {
  value: T;
  labels: Record<T, string>;
  tones: Record<T, Tone>;
  className?: string;
}) {
  return (
    <Badge tone={tones[value]} className={className}>
      {labels[value]}
    </Badge>
  );
}
