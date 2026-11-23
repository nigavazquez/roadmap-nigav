"use client";

import { useActionState, useEffect, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { DESTINATIONS } from "@/config/destinations";
import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  toOptions,
} from "@/config/enums";
import { initialActionState } from "@/lib/action-state";
import { projectKeyFromName } from "@/lib/task-code";
import { commitPeriodOptions } from "@/lib/business";
import {
  createProjectAction,
  updateProjectAction,
} from "@/modules/projects/actions";
import type {
  ProjectFormOptions,
  ProjectFormValues,
} from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

const STATUS_OPTIONS = toOptions(PROJECT_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="border-b border-border pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </h4>
  );
}

export function ProjectFormDialog({
  mode,
  projectId,
  defaultValues,
  options,
  open,
  onOpenChange,
}: {
  mode: "create" | "edit";
  projectId?: string;
  defaultValues: ProjectFormValues;
  options: ProjectFormOptions;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const action =
    mode === "create"
      ? createProjectAction
      : updateProjectAction.bind(null, projectId ?? "");

  const [state, formAction, pending] = useActionState(
    action,
    initialActionState
  );
  useActionToast(state);
  const [budgetNA, setBudgetNA] = useState(defaultValues.budgetNotApplicable);
  /*
    La clave se propone desde el nombre y deja de proponerse en cuanto alguien
    la corrige: si siguiera siguiendo al nombre, corregir el nombre después
    pisaría la clave elegida a mano.
  */
  const [clave, setClave] = useState(defaultValues.key);
  const [claveTocada, setClaveTocada] = useState(defaultValues.key !== "");

  /*
    El roadmap decide qué procesos se ofrecen, porque la tribu se deriva de él.
    Un roadmap sin catálogo no muestra ningún selector: el alta queda igual que
    antes de que las plantillas existieran, que es lo que mantiene el cambio
    aditivo para las tribus que no las usan.
  */
  const [roadmapId, setRoadmapId] = useState(defaultValues.roadmapId);
  const plantillas =
    mode === "create" ? (options.templates?.[roadmapId] ?? []) : [];
  const [versionId, setVersionId] = useState("");
  const elegida = plantillas.find((p) => p.versionId === versionId);
  const [destinos, setDestinos] = useState<string[]>([]);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const errors = state.errors ?? {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New project" : "Edit project"}
          </DialogTitle>
        </DialogHeader>

        <form action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-5">
            {state.message && !state.ok && (
              <p className="rounded-md border tone-danger px-3 py-2 text-sm">
                {state.message}
              </p>
            )}

            {plantillas.length > 0 && (
              <>
                <SectionTitle>Process</SectionTitle>
                <div className="grid grid-cols-1 gap-4">
                  <Field
                    label="Process to instantiate"
                    htmlFor="templateVersionId"
                    hint="On creation the project is born with the phases and stages of the chosen process, with their owners, durations and criteria. They can be edited afterwards without touching the definition."
                  >
                    <Select
                      id="templateVersionId"
                      name="templateVersionId"
                      value={versionId}
                      onChange={(e) => setVersionId(e.target.value)}
                    >
                      <option value="">Empty project</option>
                      {/* Agrupado por tribu: un squad puede atender varias y
                          ahí conviene ver de cuál viene cada proceso. */}
                      {[...new Set(plantillas.map((p) => p.tribe))].map((tribu) => (
                        <optgroup key={tribu} label={tribu}>
                          {plantillas
                            .filter((p) => p.tribe === tribu)
                            .map((p) => (
                              <option key={p.versionId} value={p.versionId}>
                                {p.name} · v{p.version} · {p.stages} etapas
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </Select>
                  </Field>

                  {/* Los destinos sólo aparecen si el proceso elegido se
                      ramifica: preguntarlos siempre sería pedir un dato que en
                      la mayoría de los casos no cambia nada. */}
                  {elegida?.hasDestinations && (
                    <Field
                      label="Destinations"
                      hint="Which countries it ships to. Stages that depend on the country branch out one per destination, each with its own duration."
                    >
                      <div className="flex flex-wrap gap-3">
                        {DESTINATIONS.map((d) => (
                          <label key={d.code} className="flex items-center gap-1.5 text-sm">
                            <input
                              type="checkbox"
                              checked={destinos.includes(d.code)}
                              onChange={(e) =>
                                setDestinos((prev) =>
                                  e.target.checked
                                    ? [...prev, d.code]
                                    : prev.filter((x) => x !== d.code)
                                )
                              }
                            />
                            {d.label}
                          </label>
                        ))}
                      </div>
                    </Field>
                  )}
                </div>
                <input type="hidden" name="destinations" value={destinos.join(",")} />
              </>
            )}

            <SectionTitle>General</SectionTitle>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Roadmap" htmlFor="roadmapId" required error={errors.roadmapId}>
                <Select
                  id="roadmapId"
                  name="roadmapId"
                  value={roadmapId}
                  onChange={(e) => {
                    setRoadmapId(e.target.value);
                    // Las plantillas son de la tribu del roadmap: al cambiarlo,
                    // la elegida puede ya no existir.
                    setVersionId("");
                  }}
                >
                  <option value="">Select a roadmap…</option>
                  {options.roadmaps.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Category" htmlFor="categoryId" error={errors.categoryId}>
                <Select
                  id="categoryId"
                  name="categoryId"
                  defaultValue={defaultValues.categoryId}
                >
                  <option value="">No category</option>
                  {options.categories.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {/*
              La clave va al lado del nombre porque sale de él: se propone
              mientras se escribe y se deja de proponer en cuanto alguien la
              corrige a mano. Es el prefijo del código de las tareas del
              proyecto —`PLAT-12`—, y es lo único que hay que tipear una vez por
              proyecto para que toda tarea pueda nombrarse.
            */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
              <Field label="Name" htmlFor="name" required error={errors.name}>
                <Input
                  id="name"
                  name="name"
                  defaultValue={defaultValues.name}
                  placeholder="e.g. IAM governance"
                  autoFocus
                  onChange={(e) => {
                    if (!claveTocada) setClave(projectKeyFromName(e.target.value));
                  }}
                />
              </Field>

              <Field
                label="Key"
                htmlFor="key"
                error={errors.key}
                hint={
                  mode === "edit"
                    ? "Existing tasks keep their prefix."
                    : "Task prefix: PLAT-12."
                }
              >
                <Input
                  id="key"
                  name="key"
                  value={clave}
                  onChange={(e) => {
                    setClaveTocada(true);
                    setClave(e.target.value.toUpperCase());
                  }}
                  placeholder="PLAT"
                  maxLength={8}
                  className="font-mono uppercase"
                  aria-describedby={undefined}
                />
              </Field>
            </div>

            <Field label="Description" htmlFor="description" error={errors.description}>
              <Textarea
                id="description"
                name="description"
                defaultValue={defaultValues.description}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Owner" htmlFor="ownerId" error={errors.ownerId}>
                <Select
                  id="ownerId"
                  name="ownerId"
                  defaultValue={defaultValues.ownerId}
                >
                  <option value="">Unassigned</option>
                  {options.users.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status" htmlFor="status" required error={errors.status}>
                <Select id="status" name="status" defaultValue={defaultValues.status}>
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Priority" htmlFor="priority" required error={errors.priority}>
                <Select
                  id="priority"
                  name="priority"
                  defaultValue={defaultValues.priority}
                >
                  {PRIORITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <SectionTitle>Planning</SectionTitle>
            <Field
              label="Commitment period"
              htmlFor="commitPeriod"
              error={errors.commitPeriod}
              hint="When the team commits to this work. Independent of dates and roadmap."
            >
              <Select
                id="commitPeriod"
                name="commitPeriod"
                defaultValue={defaultValues.commitPeriod}
              >
                <option value="">No period</option>
                {commitPeriodOptions(new Date(), defaultValues.commitPeriod).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Planned start" htmlFor="plannedStart" error={errors.plannedStart}>
                <Input id="plannedStart" name="plannedStart" type="date" defaultValue={defaultValues.plannedStart} />
              </Field>
              <Field label="Planned end" htmlFor="plannedEnd" error={errors.plannedEnd}>
                <Input id="plannedEnd" name="plannedEnd" type="date" defaultValue={defaultValues.plannedEnd} />
              </Field>
              <Field label="Actual start" htmlFor="actualStart" error={errors.actualStart}>
                <Input id="actualStart" name="actualStart" type="date" defaultValue={defaultValues.actualStart} />
              </Field>
              <Field label="Actual end" htmlFor="actualEnd" error={errors.actualEnd}>
                <Input id="actualEnd" name="actualEnd" type="date" defaultValue={defaultValues.actualEnd} />
              </Field>
            </div>

            <SectionTitle>Business context</SectionTitle>
            <Field label="Objective" htmlFor="objective" error={errors.objective}>
              <Textarea id="objective" name="objective" defaultValue={defaultValues.objective} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Problem it solves" htmlFor="problem" error={errors.problem}>
                <Textarea id="problem" name="problem" defaultValue={defaultValues.problem} />
              </Field>
              <Field label="Why / what for" htmlFor="rationale" error={errors.rationale}>
                <Textarea id="rationale" name="rationale" defaultValue={defaultValues.rationale} />
              </Field>
              <Field label="How it will be done" htmlFor="approach" error={errors.approach}>
                <Textarea id="approach" name="approach" defaultValue={defaultValues.approach} />
              </Field>
              <Field label="Business impact" htmlFor="businessImpact" error={errors.businessImpact}>
                <Textarea id="businessImpact" name="businessImpact" defaultValue={defaultValues.businessImpact} />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="KPI impacted" htmlFor="kpiName" error={errors.kpiName}>
                <Input id="kpiName" name="kpiName" defaultValue={defaultValues.kpiName} />
              </Field>
              <Field label="KPI target" htmlFor="kpiTarget" error={errors.kpiTarget}>
                <Input id="kpiTarget" name="kpiTarget" defaultValue={defaultValues.kpiTarget} />
              </Field>
              <Field label="Success criterion" htmlFor="successCriteria" error={errors.successCriteria}>
                <Textarea id="successCriteria" name="successCriteria" defaultValue={defaultValues.successCriteria} />
              </Field>
              <Field label="Committed SLA" htmlFor="slaCommitment" error={errors.slaCommitment}>
                <Input id="slaCommitment" name="slaCommitment" defaultValue={defaultValues.slaCommitment} />
              </Field>
            </div>

            <SectionTitle>Budget</SectionTitle>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="budgetNotApplicable"
                checked={budgetNA}
                onChange={(e) => setBudgetNA(e.target.checked)}
                className="size-4 accent-[var(--primary)]"
              />
              This project needs no budget (Not applicable)
            </label>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Planned" htmlFor="budgetPlanned" error={errors.budgetPlanned}>
                <Input id="budgetPlanned" name="budgetPlanned" type="number" step="0.01" min="0" defaultValue={defaultValues.budgetPlanned} disabled={budgetNA} placeholder={budgetNA ? "Not applicable" : undefined} />
              </Field>
              <Field label="Actual" htmlFor="budgetActual" error={errors.budgetActual}>
                <Input id="budgetActual" name="budgetActual" type="number" step="0.01" min="0" defaultValue={defaultValues.budgetActual} disabled={budgetNA} placeholder={budgetNA ? "Not applicable" : undefined} />
              </Field>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending
                ? "Saving…"
                : mode === "create"
                  ? "Create project"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
