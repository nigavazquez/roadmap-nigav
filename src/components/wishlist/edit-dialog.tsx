"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/shared/field";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";
import { triageItemAction } from "@/modules/wishlist/actions";
import type { Option, TriageFormValues } from "@/modules/wishlist/form-values";
import { AREAS } from "@/config/areas";
import { TRIBES } from "@/config/squads";
import {
  DEMAND_PRIORITY_TONE,
  IMPACT_LABELS,
  LEVEL_WEIGHT,
  TSHIRT_GLOSS,
  TSHIRT_LABELS,
  URGENCY_LABELS,
  type DemandPriorityName,
  type ImpactName,
  type UrgencyName,
} from "@/config/demand";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="border-b border-border pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </h4>
  );
}

/**
 * Edición completa de un pedido: **todos** los campos, incluso los que están
 * vacíos.
 *
 * Que un campo no tenga dato todavía no es razón para esconderlo. La planilla
 * que esto reemplaza mostraba las diecinueve columnas siempre, y completar de a
 * poco —primero lo que sabe quien pide, después lo que agrega la curación— es
 * cómo el área trabaja de verdad. Un formulario que sólo muestra lo que ya está
 * cargado no deja completar nada.
 */
export function EditItemDialog({
  itemId,
  code,
  defaultValues,
  people,
  open,
  onOpenChange,
}: {
  itemId: string;
  code: string;
  defaultValues: TriageFormValues;
  people: Option[];
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    triageItemAction.bind(null, itemId),
    initialActionState
  );
  useActionToast(state);

  const [impact, setImpact] = useState(defaultValues.impact);
  const [urgency, setUrgency] = useState(defaultValues.urgency);

  const derived = useMemo(() => {
    if (!impact || !urgency) return null;
    const score =
      LEVEL_WEIGHT[impact as ImpactName] + LEVEL_WEIGHT[urgency as UrgencyName];
    const priority: DemandPriorityName =
      score >= 5 ? "P1" : score >= 3 ? "P2" : "P3";
    return { score, priority };
  }, [impact, urgency]);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      router.refresh();
    }
  }, [state.ok, onOpenChange, router]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Edit {code}</DialogTitle>
            <DialogDescription>
              Every field of the request. What is not known yet is left empty and filled in later.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-5">
            <div className="space-y-4">
              <SectionTitle>The request</SectionTitle>

              <Field label="Title" htmlFor="title" required error={state.errors?.title}>
                <Input
                  id="title"
                  name="title"
                  defaultValue={defaultValues.title}
                  maxLength={300}
                />
              </Field>

              <Field
                label="Problem or need"
                htmlFor="problem"
                required
                error={state.errors?.problem}
              >
                <Textarea
                  id="problem"
                  name="problem"
                  rows={3}
                  defaultValue={defaultValues.problem}
                />
              </Field>

              <Field
                label="Expected business outcome"
                htmlFor="outcome"
                error={state.errors?.outcome}
              >
                <Textarea
                  id="outcome"
                  name="outcome"
                  rows={2}
                  defaultValue={defaultValues.outcome}
                />
              </Field>
            </div>

            <div className="space-y-4">
              <SectionTitle>Who and to whom</SectionTitle>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Requesting area" htmlFor="requesterArea">
                  <Select
                    id="requesterArea"
                    name="requesterArea"
                    defaultValue={defaultValues.requesterArea}
                  >
                    {AREAS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Tribe being asked" htmlFor="tribe">
                  <Select id="tribe" name="tribe" defaultValue={defaultValues.tribe}>
                    {TRIBES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field
                label="Owner"
                htmlFor="ownerId"
                hint="Stays empty while there is none; a note does not stand in for it."
              >
                <Select
                  id="ownerId"
                  name="ownerId"
                  defaultValue={defaultValues.ownerId}
                >
                  <option value="">No owner</option>
                  {people.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="space-y-4">
              <SectionTitle>Impact</SectionTitle>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="OKR it serves" htmlFor="okrRef" hint="For example, FIN O2 KR3.">
                  <Input id="okrRef" name="okrRef" defaultValue={defaultValues.okrRef} />
                </Field>

                <Field label="KPI impacted" htmlFor="kpiNote">
                  <Input id="kpiNote" name="kpiNote" defaultValue={defaultValues.kpiNote} />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Impact" htmlFor="impact">
                  <Select
                    id="impact"
                    name="impact"
                    value={impact}
                    onChange={(e) => setImpact(e.target.value)}
                  >
                    <option value="">Unrated</option>
                    {Object.entries(IMPACT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Urgency" htmlFor="urgency">
                  <Select
                    id="urgency"
                    name="urgency"
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value)}
                  >
                    <option value="">Unrated</option>
                    {Object.entries(URGENCY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Size" htmlFor="tshirt">
                  <Select id="tshirt" name="tshirt" defaultValue={defaultValues.tshirt}>
                    <option value="">Not sized</option>
                    {Object.keys(TSHIRT_LABELS).map((k) => (
                      <option key={k} value={k}>
                        {k} · {TSHIRT_GLOSS[k as keyof typeof TSHIRT_GLOSS]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="flex min-h-9 items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm">
                {derived ? (
                  <>
                    <span className="text-muted-foreground">Score</span>
                    <span className="text-lg font-semibold tabular-nums">
                      {derived.score}
                    </span>
                    <Badge tone={DEMAND_PRIORITY_TONE[derived.priority]}>
                      {derived.priority}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      computed automatically; never typed
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    With impact and urgency the score appears.
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <SectionTitle>Dependencies and notes</SectionTitle>

              <Field
                label="Tribes it depends on"
                htmlFor="dependsOnTribes"
                hint="More than one can be picked."
              >
                <select
                  id="dependsOnTribes"
                  name="dependsOnTribes"
                  multiple
                  defaultValue={defaultValues.dependsOnTribes}
                  className="min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {TRIBES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Dependency detail"
                htmlFor="dependencyNotes"
                hint="What is neither a tribe nor another request: an external supplier, a third-party system."
              >
                <Textarea
                  id="dependencyNotes"
                  name="dependencyNotes"
                  rows={2}
                  defaultValue={defaultValues.dependencyNotes}
                />
              </Field>

              <Field
                label="Tech note"
                htmlFor="techRef"
                hint="Doubts, scope, warnings. It is the curation log."
              >
                <Textarea
                  id="techRef"
                  name="techRef"
                  rows={2}
                  defaultValue={defaultValues.techRef}
                />
              </Field>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
