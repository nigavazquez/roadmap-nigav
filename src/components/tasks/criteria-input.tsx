"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseChecklist } from "@/lib/markdown";

/**
 * Criterios de aceptación, uno por renglón.
 *
 * Antes era un textarea libre, y de ahí salían criterios que después no se
 * podían tildar porque nadie escribía las viñetas. Acá cada renglón es un
 * criterio y el campo que viaja al servidor se arma en formato de checklist de
 * Markdown (`- [ ] ...`), que es el mismo que lee el detalle de la tarea.
 */
export function CriteriaInput({
  name,
  defaultValue,
}: {
  name: string;
  defaultValue: string;
}) {
  // Los criterios ya cargados pueden venir como viñetas o como casillas; se
  // preserva si estaban cumplidos para no perder ese estado al editar.
  const parsed = parseChecklist(defaultValue);
  const [items, setItems] = useState<{ text: string; checked: boolean }[]>(
    parsed.length > 0
      ? parsed.map((i) => ({ text: i.text, checked: i.checked }))
      : [{ text: "", checked: false }]
  );

  const serialized = items
    .filter((i) => i.text.trim() !== "")
    .map((i) => `- [${i.checked ? "x" : " "}] ${i.text.trim()}`)
    .join("\n");

  const update = (idx: number, text: string) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, text } : it)));
  const remove = (idx: number) =>
    setItems((prev) =>
      prev.length === 1 ? [{ text: "", checked: false }] : prev.filter((_, i) => i !== idx)
    );
  const add = () => setItems((prev) => [...prev, { text: "", checked: false }]);

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={serialized} />
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={item.text}
            onChange={(e) => update(i, e.target.value)}
            placeholder={i === 0 ? "e.g. Airflow DAG running in production" : "Another criterion"}
            aria-label={`Criterion ${i + 1}`}
            onKeyDown={(e) => {
              // Enter agrega el siguiente renglón en vez de enviar el formulario.
              if (e.key === "Enter") {
                e.preventDefault();
                if (item.text.trim() !== "" && i === items.length - 1) add();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Quitar criterio ${i + 1}`}
            onClick={() => remove(i)}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={add}>
        <Plus className="size-4" />
        Add criterion
      </Button>
    </div>
  );
}
