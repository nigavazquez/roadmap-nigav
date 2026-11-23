"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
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
import { captureItemAction } from "@/modules/wishlist/actions";
import type { Option } from "@/modules/wishlist/form-values";
import { AREAS } from "@/config/areas";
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

export function CaptureButton(props: {
  tribesWithOpenRound: string[];
  people: Option[];
  currentUserId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> New request
      </Button>
      {open && <CaptureDialog {...props} open onOpenChange={setOpen} />}
    </>
  );
}

export function CaptureDialog({
  tribesWithOpenRound,
  people,
  currentUserId,
  open,
  onOpenChange,
}: {
  /** Sólo las tribus con la carga abierta: pedirle a una cerrada no entra. */
  tribesWithOpenRound: string[];
  people: Option[];
  currentUserId: string;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    captureItemAction,
    initialActionState
  );
  useActionToast(state);

  const [impact, setImpact] = useState("");
  const [urgency, setUrgency] = useState("");

  /**
   * El puntaje se muestra **calculado en vivo**, como resultado y no como campo:
   * verlo salir de los dos niveles es lo que hace evidente que nadie lo escribe.
   */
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

  const sinRonda = tribesWithOpenRound.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>New request</DialogTitle>
            <DialogDescription>
              Five fields are all it takes. The rest helps prioritise it, and can be filled in later.
            </DialogDescription>
          </DialogHeader>

          {sinRonda ? (
            <>
              <DialogBody>
                {/* Decirlo, en lugar de mostrar un selector sin opciones. */}
                <div className="rounded-md border tone-warning px-3 py-3 text-sm">
                  <p className="font-medium">No intake round is open</p>
                  <p className="mt-1">
                    A request goes into its tribe&apos;s open round. Ask the tribe lead to open the one for the quarter, and the request lands there.
                  </p>
                </div>
              </DialogBody>
              <DialogFooter>
                <Button type="button" onClick={() => onOpenChange(false)}>
                  Got it
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogBody className="space-y-5">
                <div className="space-y-4">
                  <SectionTitle>The request</SectionTitle>

                  <Field
                    label="Title"
                    htmlFor="title"
                    required
                    error={state.errors?.title}
                    hint="The request, not the system: «API MP to BQ» shows up four times in the old spreadsheet."
                  >
                    <Input id="title" name="title" maxLength={300} required />
                  </Field>

                  <Field
                    label="Problem or need"
                    htmlFor="problem"
                    required
                    error={state.errors?.problem}
                  >
                    <Textarea id="problem" name="problem" rows={3} required />
                  </Field>

                  <Field
                    label="Expected business outcome"
                    htmlFor="outcome"
                    error={state.errors?.outcome}
                  >
                    <Textarea id="outcome" name="outcome" rows={2} />
                  </Field>
                </div>

                <div className="space-y-4">
                  <SectionTitle>Who and to whom</SectionTitle>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Requested by"
                      htmlFor="requestedById"
                      required
                      error={state.errors?.requestedById}
                    >
                      <Select
                        id="requestedById"
                        name="requestedById"
                        defaultValue={currentUserId}
                        required
                      >
                        {people.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </Select>
                    </Field>

                    <Field
                      label="Requesting area"
                      htmlFor="requesterArea"
                      required
                      error={state.errors?.requesterArea}
                    >
                      <Select id="requesterArea" name="requesterArea" required defaultValue="">
                        <option value="" disabled>
                          Pick an area
                        </option>
                        {AREAS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  <Field
                    label="Tribe being asked"
                    htmlFor="tribe"
                    required
                    error={state.errors?.tribe}
                    hint="Only tribes with intake open are offered."
                  >
                    <Select id="tribe" name="tribe" required defaultValue={tribesWithOpenRound[0]}>
                      {tribesWithOpenRound.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <div className="space-y-4">
                  <SectionTitle>Impact</SectionTitle>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="OKR it serves"
                      htmlFor="okrRef"
                      error={state.errors?.okrRef}
                      hint="For example, FIN O2 KR3."
                    >
                      <Input id="okrRef" name="okrRef" />
                    </Field>

                    <Field
                      label="KPI impacted"
                      htmlFor="kpiNote"
                      error={state.errors?.kpiNote}
                    >
                      <Input id="kpiNote" name="kpiNote" />
                    </Field>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Neither is required. With neither, the request still comes
                    in, is flagged <strong>no impact</strong> and is ordered
                    last.
                  </p>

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
                      <Select id="tshirt" name="tshirt">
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
                        With impact and urgency the score appears. Without both, the request stays unrated —which is not the same as rated low—.
                      </span>
                    )}
                  </div>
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
                  {pending ? "Filing…" : "File request"}
                </Button>
              </DialogFooter>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
