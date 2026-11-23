"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CornerUpLeft, ExternalLink, Lock, Pencil } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabPanel, type TabItem } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { EnumBadge } from "@/components/shared/enum-badge";
import { SectionCard } from "@/components/shared/section-card";
import { Markdown } from "@/components/shared/markdown";
import {
  InlineInput,
  InlineSelect,
  InlineText,
  InlineTextarea,
  type InlineSaveResult,
} from "@/components/shared/inline-edit";
import {
  ATTENTION_SIZE_GLOSS,
  ATTENTION_SIZE_LABELS,
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  WORK_KIND_LABELS,
  TASK_STATUS_TONE,
  toOptions,
  type PriorityName,
  type TaskStatusName,
} from "@/config/enums";
import { formatDate } from "@/lib/dates";
import { formatHours } from "@/lib/utils";
import { getDueStatus } from "@/lib/business";
import { parseChecklist } from "@/lib/markdown";
import {
  blockTaskAction,
  createSubtaskAction,
  getTaskDetailAction,
  moveTaskAction,
  patchTaskAction,
  setTaskTagsAction,
} from "@/modules/tasks/actions";
import type { TaskDetail } from "@/modules/tasks/detail";
import type { TaskFormValues } from "@/modules/tasks/form-values";
import { BlockTaskDialog, type BlockInput } from "@/components/kanban/block-task-dialog";
import { AcceptanceCriteria } from "./acceptance-criteria";
import { PriorityMark } from "@/components/shared/priority-mark";
import { CommentsSection } from "@/components/comments/comments-section";
import { TaskTags } from "./task-tags";
import {
  ActivityTab,
  AgentLogTab,
  LinksTab,
  RelationsTab,
} from "./task-collab-tabs";

const STATUS_OPTIONS = toOptions(TASK_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);
const SIZE_OPTIONS = toOptions(ATTENTION_SIZE_LABELS).map((o) => ({
  value: o.value,
  label: `${o.label} · ${ATTENTION_SIZE_GLOSS[o.value]}`,
}));
const WORK_KIND_OPTIONS = toOptions(WORK_KIND_LABELS);

const TABS: TabItem[] = [
  { value: "detalle", label: "Details" },
  { value: "comments", label: "Comments" },
  { value: "bitacora", label: "Log" },
  { value: "actividad", label: "Activity" },
  { value: "relaciones", label: "Relations" },
  { value: "archivos", label: "Files" },
];

/**
 * Un dato de la ficha: rótulo a la izquierda, valor editable a la derecha.
 *
 * La aclaración del rótulo —de dónde sale un valor que nadie escribe— va en el
 * `title` y se anuncia con el subrayado punteado, en vez de ocupar un segundo
 * renglón. Cinco de los nueve datos tienen una, así que cuando iban abajo la
 * ficha medía casi el doble, estiraba el modal hasta el tope de la pantalla y
 * dejaba la columna de la izquierda con un vacío enorme al lado. Es una
 * explicación que se lee una vez y después estorba siempre.
 */
function Attr({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-3 border-b border-border/60 py-1 last:border-0">
      <dt className="text-xs text-muted-foreground">
        {hint ? (
          <abbr
            title={hint}
            className="cursor-help border-b border-dotted border-current no-underline"
          >
            {label}
          </abbr>
        ) : (
          label
        )}
      </dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** Valor que el dominio calcula y nadie escribe a mano. */
function Derived({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block px-1.5 py-0.5 text-muted-foreground">{children}</span>
  );
}

/**
 * Criterios de aceptación: se tildan de a uno o se reescribe la lista entera.
 *
 * No usa `InlineTextarea` porque su modo lectura es un botón, y meter las
 * casillas adentro dejaría un control dentro de otro: tildar abriría el editor.
 * Acá el lápiz vive en el encabezado del recuadro y la lista queda operable.
 */
function CriteriaSection({
  taskId,
  text,
  canEdit,
  onSave,
}: {
  taskId: string;
  text: string;
  canEdit: boolean;
  onSave: (next: string) => Promise<InlineSaveResult>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const items = parseChecklist(text);

  function open() {
    setDraft(text);
    setError(null);
    setEditing(true);
  }

  function save() {
    startTransition(async () => {
      const result = await onSave(draft);
      if (result.ok) setEditing(false);
      else setError(result.message ?? "Could not save.");
    });
  }

  if (editing) {
    return (
      <SectionCard title="Acceptance criteria">
        <textarea
          autoFocus
          aria-label="Acceptance criteria"
          rows={6}
          value={draft}
          disabled={pending}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
            if (e.key === "Escape") { e.preventDefault(); setEditing(false); }
          }}
          className="w-full resize-y rounded-md border border-input bg-background px-2 py-1 font-mono text-xs leading-relaxed outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        />
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={save}
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setEditing(false)}
            className="rounded-md border border-border px-3 py-1 text-xs transition-colors hover:bg-muted disabled:opacity-60"
          >
            Cancel
          </button>
          <span className="text-xs text-muted-foreground">
            One per line. They get ticked off one by one.
          </span>
        </div>
        {error && <p role="alert" className="mt-1 text-xs text-[var(--sem-red)]">{error}</p>}
      </SectionCard>
    );
  }

  if (items.length === 0) {
    return (
      <SectionCard title="Acceptance criteria">
        {canEdit ? (
          <button
            type="button"
            onClick={open}
            className="-mx-1.5 flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm text-muted-foreground transition-colors hover:bg-muted"
          >
            <span className="flex-1">No criteria. Write one per line.</span>
            <Pencil className="size-3 shrink-0" aria-hidden />
          </button>
        ) : (
          <p className="text-sm text-muted-foreground">No criteria.</p>
        )}
      </SectionCard>
    );
  }

  return (
    <div className="relative">
      <AcceptanceCriteria taskId={taskId} text={text} canEdit={canEdit} />
      {canEdit && (
        <button
          type="button"
          onClick={open}
          aria-label="Edit the criteria list"
          title="Edit the whole list"
          className="absolute right-2 top-1.5 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="size-3" aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * Ficha de una tarea: se lee y se edita en el mismo lugar.
 *
 * Reemplaza el par "modal de detalle + modal de formulario". Ese recorrido
 * tenía dos problemas: para corregir una fecha había que abrir un formulario
 * con los doce campos, y desde el Gantt el botón Editar navegaba al proyecto,
 * o sea que arreglar un dato costaba perder la vista en la que se estaba.
 *
 * Va centrada y ancha. Se probó primero como panel lateral —que conserva a la
 * vista el Gantt o el tablero de atrás— y no convenció: el ancho de un costado
 * obliga a apilar todo en una columna y la ficha de datos queda lejos, abajo
 * de una descripción larga. Centrada entran las dos columnas, que es como se
 * lee mejor: a la izquierda lo que se lee de corrido, a la derecha lo que se
 * consulta de un vistazo.
 *
 * Todo lo que se ve se pide al abrir, incluidas las listas de fases, sprints y
 * personas: son cortas, se traen una sola vez por apertura —no por fila— y con
 * eso la edición ya no necesita el contexto de la pantalla del proyecto.
 *
 * El **estado** no se guarda como los demás campos: pasa por `moveTaskAction`,
 * que sella las fechas reales y resuelve los bloqueos, y pasar a "bloqueado"
 * pide el motivo antes de escribir.
 */
export function TaskPanel({
  detail: initial,
  open,
  onOpenChange,
}: {
  detail: TaskDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [detail, setDetail] = useState(initial);
  const [tab, setTab] = useState("detalle");
  const [blocking, setBlocking] = useState(false);
  const [blockPending, startBlock] = useTransition();
  const [statusError, setStatusError] = useState<string | null>(null);
  const router = useRouter();

  const v = detail.values;
  const canEdit = detail.canEdit;
  const progress = Number(v.progress) || 0;
  const due = getDueStatus(v.dueDate || null, v.status === "COMPLETED");

  /** Guarda un campo y se queda con lo que devolvió el servidor. */
  async function patch(
    changes: Partial<TaskFormValues>
  ): Promise<InlineSaveResult> {
    const result = await patchTaskAction(detail.id, changes);
    if (!result.ok) return { ok: false, message: result.message };
    setDetail(result.detail);
    // La vista de atrás —Gantt, tablero, listado— muestra los mismos datos.
    router.refresh();
    return { ok: true };
  }

  async function reload() {
    const result = await getTaskDetailAction(detail.id);
    if (result.ok) setDetail(result.detail);
    router.refresh();
  }

  /**
   * Las etiquetas no van por `patch`: no son un campo de la tarea sino filas de
   * su propia tabla, y su alta escribe en el catálogo del squad. Se manda el
   * juego completo, que es lo que el control tiene en la mano.
   */
  async function saveTags(names: string[]) {
    const result = await setTaskTagsAction(detail.id, names);
    if (!result.ok) return { ok: false, message: result.message };
    setDetail(result.detail);
    router.refresh();
    return { ok: true };
  }

  /** Alta en línea de una subtarea, desde la solapa de relaciones. */
  async function addSubtask(title: string) {
    const result = await createSubtaskAction(detail.id, title);
    if (!result.ok) return { ok: false, message: result.message };
    setDetail(result.detail);
    router.refresh();
    return { ok: true };
  }

  async function changeStatus(next: string): Promise<InlineSaveResult> {
    if (next === v.status) return { ok: true };
    // Bloquear sin decir por qué no le sirve a nadie: el motivo se pide antes
    // de escribir el estado, igual que al arrastrar la tarjeta en el tablero.
    if (next === "BLOCKED") {
      setBlocking(true);
      return { ok: true };
    }
    const result = await moveTaskAction(detail.id, next);
    if (!result.ok) {
      return { ok: false, message: result.message ?? "Could not change the status." };
    }
    await reload();
    return { ok: true };
  }

  function confirmBlock(input: BlockInput) {
    startBlock(async () => {
      const result = await blockTaskAction(detail.id, input);
      if (result.ok) {
        setBlocking(false);
        setStatusError(null);
        await reload();
      } else {
        setStatusError(result.message ?? "Could not block the task.");
      }
    });
  }

  const criteriaCount = parseChecklist(v.acceptanceCriteria).length;
  const c = detail.collab;
  /*
    El contador de cada solapa se ve desde que se abre el panel: es lo que
    permite decidir a cuál ir sin entrar a las seis. Por eso los datos viajan
    con el detalle en vez de pedirse al hacer clic.
  */
  const counts: Record<string, number> = {
    detalle: criteriaCount,
    comentarios: c.comments.length,
    bitacora: c.agentLog.length,
    actividad: c.activity.length,
    relaciones: c.subtasks.length + (detail.parentId ? 1 : 0),
    archivos: c.links.length,
  };
  const tabs = TABS.map((t) =>
    counts[t.value] ? { ...t, count: counts[t.value] } : t
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-5xl" aria-describedby={undefined}>
          <DialogHeader className="pb-3">
            {/* `pr-8` deja lugar al botón de cerrar que dibuja el diálogo. */}
            <div className="min-w-0 pr-8">
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                {/*
                  El número va primero y en monoespaciada: es lo que alguien
                  copia o dice en voz alta para nombrar esta tarea. El id
                  interno es un cuid y el título cambia, así que sin esto no
                  había forma de referirse a una tarea fuera de la pantalla.

                  Es el código propio —`PLAT-12`— y no el de Azure DevOps: ese
                  sólo lo tienen las tareas importadas, así que como número de
                  la tarea dejaba sin nombre a todo lo que nace acá. Bajó a
                  procedencia, abajo del título.
                */}
                {detail.code && (
                  <>
                    <span className="font-mono font-medium text-foreground">
                      {detail.code}
                    </span>
                    ·
                  </>
                )}
                <Link
                  href={`/projects/${detail.projectId}`}
                  className="inline-flex items-center gap-1 hover:text-primary hover:underline"
                >
                  {detail.projectName}
                  <ExternalLink className="size-3" aria-hidden />
                </Link>
                {detail.phaseName && <>· {detail.phaseName}</>}
                {detail.sprintName && <>· {detail.sprintName}</>}
              </p>
              {detail.parentTitle && (
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <CornerUpLeft className="size-3 shrink-0" aria-hidden />
                  subtask of <span className="truncate">{detail.parentTitle}</span>
                </p>
              )}

              {/*
                De dónde vino, cuando vino de algún lado. Era el número de la
                tarea hasta que hubo uno propio; ahora es procedencia, que es lo
                que siempre fue: un dato del sistema de origen, útil para volver
                al work item y nada más. Rotulado, porque `#16022` suelto se
                leía como el número de esta tarea.
              */}
              {detail.externalId && (
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <span>ADO</span>
                  {detail.externalUrl ? (
                    <a
                      href={detail.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono hover:text-primary hover:underline"
                      title="Open in Azure DevOps"
                    >
                      #{detail.externalId}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ) : (
                    <span className="font-mono">#{detail.externalId}</span>
                  )}
                </p>
              )}
            </div>

            <DialogTitle asChild>
              <h2 className="mt-2 pr-8 text-base font-semibold leading-snug">
                <InlineText
                  value={v.title}
                  canEdit={canEdit}
                  ariaLabel="Task title"
                  placeholder="Untitled"
                  inputClassName="text-base font-semibold"
                  onSave={(title) => patch({ title })}
                />
              </h2>
            </DialogTitle>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div>
                <InlineSelect
                  value={v.status}
                  options={STATUS_OPTIONS}
                  canEdit={canEdit}
                  ariaLabel="Status"
                  onSave={changeStatus}
                  renderValue={(value) => (
                    <EnumBadge
                      value={value as TaskStatusName}
                      labels={TASK_STATUS_LABELS}
                      tones={TASK_STATUS_TONE}
                    />
                  )}
                />
              </div>
              <div>
                <InlineSelect
                  value={v.priority}
                  options={PRIORITY_OPTIONS}
                  canEdit={canEdit}
                  ariaLabel="Priority"
                  onSave={(priority) => patch({ priority })}
                  renderValue={(value) => (
                    <PriorityMark value={value as PriorityName} />
                  )}
                />
              </div>
              {/*
                El único avance de la ficha. Estaba acá y otra vez en la lista
                de datos, diciendo lo mismo dos veces a diez centímetros de
                distancia; queda el de arriba, que es el que se mira al abrir,
                y se le cuelga de dónde sale el número.
              */}
              <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                <abbr
                  title={
                    v.progressManual
                      ? "Entered by hand: the calculation does not override it."
                      : detail.subtaskCount > 0
                        ? "Comes from closed subtasks, cancelled ones excluded."
                        : "Comes from the status: 100% when completed, 0% otherwise."
                  }
                  className="cursor-help border-b border-dotted border-current no-underline"
                >
                  Progress
                </abbr>
                <Progress value={progress} className="w-20" />
                <span className="tabular-nums text-foreground">{progress}%</span>
              </span>
            </div>

            {statusError && (
              <p role="alert" className="mt-2 text-xs text-[var(--sem-red)]">
                {statusError}
              </p>
            )}

            {detail.blockerReason && (
              <p className="mt-3 flex items-start gap-2 rounded-md tone-danger px-3 py-2 text-sm">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{detail.blockerReason}</span>
              </p>
            )}

            <Tabs
              items={tabs}
              value={tab}
              onValueChange={setTab}
              idPrefix={`task-${detail.id}`}
              className="mt-3 -mb-3 border-b-0"
            />
          </DialogHeader>

          <DialogBody className="border-t border-border">
            <TabPanel value="detalle" active={tab === "detalle"} idPrefix={`task-${detail.id}`}>
              {/*
                Dos columnas: lo que se lee de corrido a la izquierda, lo que se
                consulta a la derecha. Con todo en una sola columna una
                descripción larga —las de este tablero lo son— empuja fechas,
                horas y responsable fuera de la pantalla.
              */}
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="min-w-0 space-y-4">
                  <SectionCard title="Description">
                    <InlineTextarea
                      value={v.description}
                      canEdit={canEdit}
                      ariaLabel="Description"
                      placeholder="No description."
                      onSave={(description) => patch({ description })}
                    >
                      <Markdown text={v.description} className="text-sm leading-relaxed" />
                    </InlineTextarea>
                  </SectionCard>

                  <CriteriaSection
                    taskId={detail.id}
                    text={v.acceptanceCriteria}
                    canEdit={canEdit}
                    onSave={(acceptanceCriteria) => patch({ acceptanceCriteria })}
                  />
                </div>

                <SectionCard
                  title="Data"
                  className="h-fit md:sticky md:top-0"
                  bodyClassName="px-3 py-1"
                >
                  <dl>
                    {/*
                      Las etiquetas van primero de la ficha porque no son un
                      dato más: son el eje por el que alguien busca esta tarea
                      —deuda técnica, seguridad, una iniciativa que cruza
                      proyectos— y lo único de acá que se puede editar sin abrir
                      un selector.
                    */}
                    <Attr label="Tags">
                      <TaskTags
                        tags={detail.tags}
                        catalog={detail.options.tags}
                        canEdit={canEdit}
                        onSave={saveTags}
                      />
                    </Attr>

                    <Attr label="Owner">
                      <InlineSelect
                        value={v.ownerId}
                        options={detail.options.users}
                        canEdit={canEdit}
                        ariaLabel="Owner"
                        emptyLabel="Unassigned"
                        onSave={(ownerId) => patch({ ownerId })}
                      />
                    </Attr>

                    {/* Las subtareas heredan la fase del padre: no se elige. */}
                    {!v.parentId && (
                      <Attr label="Phase">
                        <InlineSelect
                          value={v.phaseId}
                          options={detail.options.phases}
                          canEdit={canEdit}
                          ariaLabel="Phase"
                          emptyLabel="Pick a phase"
                          onSave={(phaseId) => patch({ phaseId })}
                        />
                      </Attr>
                    )}

                    {/*
                      El valor es el nombre del sprint —o "Backlog"— y nada más.
                      Antes, cuando la fecha fin no caía en ninguno, en la
                      ranura del valor aparecía la frase "Backlog: la fecha fin
                      no cae en ningún sprint": tres renglones para decir una
                      palabra, repitiendo además lo que ya aclara el rótulo.
                    */}
                    <Attr
                      label="Sprint"
                      hint={
                        v.sprintId
                          ? "Pinned by hand: dates no longer move it."
                          : "The due date decides. With no date landing in a sprint, it stays in the backlog."
                      }
                    >
                      <InlineSelect
                        value={v.sprintId}
                        options={detail.options.sprints}
                        canEdit={canEdit}
                        ariaLabel="Sprint"
                        emptyLabel="Automatic (by due date)"
                        onSave={(sprintId) => patch({ sprintId })}
                        renderValue={(value, label) =>
                          value ? label : (detail.sprintName ?? "Backlog")
                        }
                      />
                    </Attr>

                    <Attr label="Planned start">
                      <InlineInput
                        type="date"
                        value={v.startDate}
                        canEdit={canEdit}
                        ariaLabel="Planned start"
                        format={(d) => formatDate(d)}
                        onSave={(startDate) => patch({ startDate })}
                      />
                    </Attr>

                    <Attr label="Planned end">
                      <InlineInput
                        type="date"
                        value={v.dueDate}
                        canEdit={canEdit}
                        ariaLabel="Planned end"
                        format={(d) => (
                          <span className={due === "overdue" ? "text-[var(--tone-warning-fg)]" : ""}>
                            {formatDate(d)}
                          </span>
                        )}
                        onSave={(dueDate) => patch({ dueDate })}
                      />
                    </Attr>

                    <Attr label="Actual start" hint="when moving to in progress">
                      <Derived>{formatDate(v.actualStart || null) || "—"}</Derived>
                    </Attr>

                    <Attr label="Actual end" hint="on completion">
                      <Derived>{formatDate(v.actualEnd || null) || "—"}</Derived>
                    </Attr>

                    <Attr label="Estimated hours">
                      <InlineInput
                        type="number"
                        step="0.5"
                        min="0"
                        value={v.estimatedHours}
                        canEdit={canEdit}
                        ariaLabel="Estimated hours"
                        format={(h) => formatHours(Number(h))}
                        onSave={(estimatedHours) => patch({ estimatedHours })}
                      />
                    </Attr>

                    <Attr label="Size" hint="human attention, not hours">
                      <InlineSelect
                        value={v.size}
                        options={SIZE_OPTIONS}
                        canEdit={canEdit}
                        emptyLabel="No size"
                        ariaLabel="Size"
                        onSave={(size) => patch({ size })}
                      />
                    </Attr>

                    <Attr label="Work type">
                      <InlineSelect
                        value={v.workKind}
                        options={WORK_KIND_OPTIONS}
                        canEdit={canEdit}
                        emptyLabel="Not set"
                        ariaLabel="Work type"
                        onSave={(workKind) => patch({ workKind })}
                      />
                    </Attr>

                    <Attr label="Hours used" hint="working days in the stretch">
                      <Derived>
                        {v.spentHours ? formatHours(Number(v.spentHours)) : "—"}
                      </Derived>
                    </Attr>

                  </dl>
                </SectionCard>
              </div>
            </TabPanel>

            <TabPanel value="comments" active={tab === "comments"} idPrefix={`task-${detail.id}`}>
              <CommentsSection
                target={{ taskId: detail.id }}
                comments={c.comments}
                canComment={canEdit}
                canModerate={canEdit}
                currentUserId={detail.currentUserId}
                /*
                  El detalle vive en estado del cliente: se pide una vez al abrir
                  el panel. `revalidatePath` refresca la vista de atrás pero no
                  este estado, así que sin esto el comentario recién escrito no
                  aparecía hasta cerrar y volver a abrir el modal.
                */
                onChanged={reload}
              />
            </TabPanel>

            <TabPanel value="bitacora" active={tab === "bitacora"} idPrefix={`task-${detail.id}`}>
              <AgentLogTab entries={c.agentLog} />
            </TabPanel>

            <TabPanel value="actividad" active={tab === "actividad"} idPrefix={`task-${detail.id}`}>
              <ActivityTab entries={c.activity} />
            </TabPanel>

            <TabPanel value="relaciones" active={tab === "relaciones"} idPrefix={`task-${detail.id}`}>
              <RelationsTab
                parentId={detail.parentId}
                parentTitle={detail.parentTitle}
                subtasks={c.subtasks}
                canEdit={canEdit}
                onCreateSubtask={addSubtask}
              />
            </TabPanel>

            <TabPanel value="archivos" active={tab === "archivos"} idPrefix={`task-${detail.id}`}>
              <LinksTab links={c.links} />
            </TabPanel>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {blocking && (
        <BlockTaskDialog
          open
          taskTitle={v.title}
          users={detail.options.users}
          pending={blockPending}
          onCancel={() => setBlocking(false)}
          onConfirm={confirmBlock}
        />
      )}
    </>
  );
}
