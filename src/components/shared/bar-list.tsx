import { cn } from "@/lib/utils";
import type { Tone } from "@/config/enums";

/*
  Se apoya en los tokens de tono y no en la paleta cruda de Tailwind, que era
  de dónde salían los `bg-indigo-500` que quedaban de la marca vieja. Usa el
  color de *texto* de cada tono: es el más saturado de la terna y el que tiene
  contraste garantizado contra la tarjeta en los dos modos.
*/
const TONE_BG: Record<Tone, string> = {
  neutral: "bg-[var(--tone-neutral-fg)]",
  info: "bg-[var(--tone-info-fg)]",
  progress: "bg-[var(--tone-progress-bg)]",
  review: "bg-[var(--tone-review-fg)]",
  success: "bg-[var(--tone-success-fg)]",
  warning: "bg-[var(--tone-warning-fg)]",
  danger: "bg-[var(--tone-danger-fg)]",
  critical: "bg-[var(--tone-critical-fg)]",
  cancelled: "bg-[var(--tone-cancelled-fg)]",
};

export interface BarItem {
  label: string;
  value: number;
  tone: Tone;
}

/** Gráfico de barras horizontales simple (sin dependencias externas). */
export function BarList({ items }: { items: BarItem[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const visible = items.filter((i) => i.value > 0);

  if (visible.length === 0) {
    return <p className="text-sm text-muted-foreground">No data.</p>;
  }

  return (
    <ul className="space-y-2.5">
      {visible.map((item) => (
        <li key={item.label} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0 truncate text-muted-foreground">
            {item.label}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full", TONE_BG[item.tone])}
              style={{ width: `${(item.value / max) * 100}%` }}
            />
          </div>
          <span className="w-6 shrink-0 text-right font-medium tabular-nums">
            {item.value}
          </span>
        </li>
      ))}
    </ul>
  );
}
