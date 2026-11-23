"use client";

import { useOptimistic, useState, useTransition } from "react";
import { parseChecklist } from "@/lib/markdown";
import { toggleAcceptanceCriterionAction } from "@/modules/tasks/actions";
import { InlineMarkdown } from "@/components/shared/markdown";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";

/**
 * Criterios de aceptación con casillas para ir tildando lo que se cumple.
 *
 * El estado vive dentro del propio texto (`- [x]`), así que tildar reescribe
 * el campo de la tarea. La lista se arma de las viñetas del texto: los
 * criterios del tablero están escritos como viñetas comunes y se tratan como
 * criterios sin cumplir, en vez de no mostrar nada hasta que alguien los
 * reescriba.
 *
 * El componente se queda con el texto que devuelve el servidor y no con el que
 * recibió por props: la tarjeta del tablero conserva el valor con el que se
 * renderizó la página, y si nos apoyáramos en él las tildadas volverían atrás
 * apenas termina la transición.
 */
export function AcceptanceCriteria({
  taskId,
  text: initialText,
  canEdit,
}: {
  taskId: string;
  text: string;
  canEdit: boolean;
}) {
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const items = parseChecklist(text);
  const [checked, applyOptimistic] = useOptimistic(
    items.map((i) => i.checked),
    (state: boolean[], change: { index: number; value: boolean }) =>
      state.map((c, i) => (i === change.index ? change.value : c))
  );

  if (items.length === 0) return null;

  const done = checked.filter(Boolean).length;

  function onToggle(index: number, value: boolean) {
    setError(null);
    startTransition(async () => {
      applyOptimistic({ index, value });
      const result = await toggleAcceptanceCriterionAction(taskId, index, value);
      if (result.ok && result.text !== undefined) {
        setText(result.text);
      } else {
        setError(result.message ?? "Could not save the criterion.");
      }
    });
  }

  return (
    <SectionCard
      title="Acceptance criteria"
      aside={
        <span className="text-xs tabular-nums text-muted-foreground">
          {done}/{items.length} cumplidos
        </span>
      }
    >
      <Progress
        value={(done / items.length) * 100}
        barClassName={done === items.length ? "bg-[var(--sem-green)]" : undefined}
      />

      <ul className="mt-3 space-y-2">
        {items.map((item, i) => (
          <li key={i}>
            <label
              className={`flex items-start gap-2 text-sm ${
                canEdit ? "cursor-pointer" : ""
              }`}
            >
              <input
                type="checkbox"
                checked={checked[i] ?? false}
                disabled={!canEdit || pending}
                onChange={(e) => onToggle(i, e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
              />
              <span className={checked[i] ? "text-muted-foreground line-through" : ""}>
                <InlineMarkdown text={item.text} />
              </span>
            </label>
          </li>
        ))}
      </ul>

      {error && <p className="mt-2 text-xs text-[var(--tone-danger-fg)]">{error}</p>}
    </SectionCard>
  );
}
