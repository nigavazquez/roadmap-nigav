"use client";

import { useActionState, useEffect, useRef } from "react";
import { initialActionState } from "@/lib/action-state";
import { setCapacityAction } from "@/modules/capacity/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const KTLO_FIELDS = ["ktloPlannedHours", "ktloActualHours"] as const;

/**
 * Alta/edición de la capacidad de una persona en un sprint. Es un upsert, así
 * que el mismo formulario sirve para cargar por primera vez y para corregir.
 *
 * En modo por atención la disponibilidad es **foco** y se suma el KTLO. Un campo
 * de KTLO vacío no se manda: el formulario arranca en blanco, y guardar sólo el
 * foco no tiene que borrar el KTLO que ya estaba.
 */
export function CapacityForm({
  sprintId,
  people,
  mode = "HOURS",
}: {
  sprintId: string;
  people: Option[];
  mode?: "HOURS" | "ATTENTION";
}) {
  const attention = mode === "ATTENTION";
  const [state, formAction, pending] = useActionState(
    setCapacityAction,
    initialActionState
  );
  useActionToast(state);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  const errors = state.errors ?? {};

  return (
    <form
      ref={formRef}
      action={(formData) => {
        for (const k of KTLO_FIELDS) if (formData.get(k) === "") formData.delete(k);
        formAction(formData);
      }}
      className="space-y-3"
    >
      <input type="hidden" name="sprintId" value={sprintId} />
      {state.message && (
        <p
          className={`rounded-md px-3 py-2 text-sm ${
            state.ok ? "tone-success" : "tone-danger"
          }`}
        >
          {state.message}
        </p>
      )}
      <div
        className={`grid gap-3 sm:items-end ${
          attention ? "sm:grid-cols-[1fr_auto_auto_auto_auto]" : "sm:grid-cols-[1fr_auto_auto]"
        }`}
      >
        <Field label="Person" htmlFor="userId" required error={errors.userId}>
          <Select id="userId" name="userId" defaultValue="">
            <option value="" disabled>
              Pick a person
            </option>
            {people.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={attention ? "Focus hours" : "Available hours"}
          htmlFor="availableHours"
          required
          error={errors.availableHours}
          hint={
            attention
              ? "Focus hours in this sprint, excluding meetings. Support is not subtracted here: it is entered as KTLO."
              : "In this sprint, excluding meetings and support."
          }
        >
          <Input
            id="availableHours"
            name="availableHours"
            type="number"
            step="any"
            min="0"
            className="sm:w-36"
          />
        </Field>
        {attention && (
          <>
            <Field
              label="KTLO planned (h)"
              htmlFor="ktloPlannedHours"
              error={errors.ktloPlannedHours}
              hint="Optional. Empty keeps what was entered."
            >
              <Input
                id="ktloPlannedHours"
                name="ktloPlannedHours"
                type="number"
                step="any"
                min="0"
                className="sm:w-28"
              />
            </Field>
            <Field
              label="KTLO actual (h)"
              htmlFor="ktloActualHours"
              error={errors.ktloActualHours}
              hint="Real support hours, at sprint end."
            >
              <Input
                id="ktloActualHours"
                name="ktloActualHours"
                type="number"
                step="any"
                min="0"
                className="sm:w-28"
              />
            </Field>
          </>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
