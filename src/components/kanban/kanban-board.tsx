"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { GripVertical, Lock, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  TASK_STATUS_LABELS,
  type PriorityName,
  type TaskStatusName,
} from "@/config/enums";
import { blockTaskAction, moveTaskAction } from "@/modules/tasks/actions";
import { getDueStatus } from "@/lib/business";
import { daysUntil, formatDate } from "@/lib/dates";
import { BlockTaskDialog, type BlockInput } from "./block-task-dialog";
import { TaskPanelHost } from "@/components/tasks/task-panel-host";
import type { Option } from "@/modules/projects/form-values";
import { PriorityMark } from "@/components/shared/priority-mark";
import { TagChips } from "@/components/tasks/task-tags";

export interface KanbanCard {
  id: string;
  /**
   * Código con el que se nombra la tarea: `PLAT-12`. Va en la tarjeta porque el
   * tablero es donde se la busca para decir «mirá la PLAT-12»: el id interno es
   * un cuid y el título es largo y cambia.
   *
   * Reemplazó al número de Azure DevOps, que lo tenían sólo las tareas
   * importadas y dejaba sin número a todo lo que nace acá.
   */
  code: string | null;
  /** Las etiquetas puestas, para verlas sin abrir la tarjeta. */
  tags: { name: string; slug: string }[];
  title: string;
  status: string;
  priority: PriorityName;
  dueDate: string | null;
  projectId: string;
  projectName: string;
  ownerName: string | null;
  canMove: boolean;
  /** Motivo del bloqueo vigente, si la tarea está bloqueada. */
  blockerReason: string | null;
  collaboratorNames: string[];
  /**
   * Avance de la tarea según sus subtareas cumplidas. `null` cuando la tarea no
   * tiene subtareas: ahí el avance es binario y lo dice el estado, así que una
   * barra no aportaría nada.
   *
   * Las subtareas canceladas no cuentan, ni arriba ni abajo de la fracción:
   * no son trabajo cumplido ni pendiente. Lo decide `progressFromChildren`,
   * la misma función que mantiene `Task.derivedProgress`.
   */
  subtasks: { done: number; total: number; percent: number } | null;
  /**
   * Avance declarado a mano cuando contradice el de las subtareas. Se muestra
   * al pasar el mouse, para que la tarjeta no discuta en silencio con lo que
   * dice el detalle de la tarea.
   */
  declaredProgress: number | null;
}

/** Días de atraso de una tarea vencida; `0` si no está vencida. */
function overdueDays(card: KanbanCard): number {
  if (card.status === "COMPLETED" || card.status === "CANCELLED") return 0;
  const days = daysUntil(card.dueDate);
  return days != null && days < 0 ? -days : 0;
}

/**
 * Color del texto de la fecha. `overdue` usa el tono ámbar y no rojo, para no
 * pisarse con el rojo que ahora significa "bloqueada": el atraso ya se lee por
 * el tinte de la tarjeta y el badge de días.
 */
const DUE_TONE = {
  overdue: "text-[var(--tone-warning-fg)]",
  due_soon: "text-[var(--sem-yellow)]",
  on_track: "text-muted-foreground",
} as const;

/**
 * Fondo de la tarjeta según su situación. Los tokens `--tone-*-bg` ya son
 * tintes suaves definidos para claro y oscuro, así que la tarjeta resalta sin
 * volverse ilegible.
 *
 * Bloqueada gana sobre atrasada: si algo está trabado, eso explica el atraso y
 * es la acción que hay que tomar. El badge de días de atraso se sigue viendo.
 */
function cardTone(card: KanbanCard): string {
  if (card.status === "BLOCKED") {
    return "border-[var(--tone-danger-bd)] bg-[var(--tone-danger-bg)]";
  }
  if (overdueDays(card) > 0) {
    return "border-[var(--tone-warning-bd)] bg-[var(--tone-warning-bg)]";
  }
  return "border-border bg-card";
}

/**
 * Avance de la tarea por subtareas cumplidas.
 *
 * Sólo aparece si la tarea tiene subtareas: en una hoja el avance es binario y
 * ya lo dice la columna en la que está la tarjeta, así que una barra al 0% o al
 * 100% en cada tarjeta sería ruido.
 *
 * El color no es semántico —no significa bien ni mal— así que usa el tono de la
 * marca y no el semáforo. Que una tarea vaya 2 de 5 no es un problema; es su
 * estado.
 */
function SubtaskProgress({
  subtasks,
  declaredProgress,
}: {
  subtasks: NonNullable<KanbanCard["subtasks"]>;
  declaredProgress: number | null;
}) {
  const { done, total, percent } = subtasks;
  const label = `${done} of ${total} ${total === 1 ? "subtask" : "subtasks"}`;
  return (
    <div
      className="mt-2"
      title={
        declaredProgress == null
          ? label
          : `${label}. Progress declared by hand: ${declaredProgress}%.`
      }
    >
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">{label}</span>
        <span className="tabular-nums font-medium">{percent}%</span>
      </div>
      <div
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-border"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Avance: ${label}`}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      {declaredProgress != null && (
        /* La tarjeta muestra lo que dicen las subtareas; si alguien declaró
           otro número a mano, se avisa en vez de elegir uno en silencio. */
        <p className="mt-1 text-xs text-[var(--tone-warning-fg)]">
          Declarado {declaredProgress}%
        </p>
      )}
    </div>
  );
}

function CardView({
  card,
  dragging,
  onOpen,
  handleProps,
}: {
  card: KanbanCard;
  dragging?: boolean;
  onOpen?: () => void;
  /** Props del asidero de arrastre; sólo los 6 puntitos arrastran. */
  handleProps?: Record<string, unknown>;
}) {
  const due = getDueStatus(card.dueDate, card.status === "COMPLETED");
  const late = overdueDays(card);
  return (
    <div
      className={cn(
        "rounded-md border p-3 shadow-sm",
        cardTone(card),
        dragging && "opacity-60 ring-2 ring-ring"
      )}
    >
      <div className="flex items-start gap-1.5">
        {card.canMove && (
          <span
            {...handleProps}
            className="mt-0.5 shrink-0 cursor-grab touch-none text-muted-foreground hover:text-foreground"
            aria-label="Drag to change status"
            role="button"
            tabIndex={-1}
          >
            <GripVertical className="size-4" />
          </span>
        )}
        {/*
          El número va como prefijo del título y no en un renglón propio: sumar
          una línea a cada tarjeta le costaría alto a una columna entera para un
          dato que se lee de reojo. En gris y monoespaciada, así el título sigue
          dominando y el número se encuentra igual barriendo con la vista.
        */}
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 flex-1 text-left text-sm font-medium leading-tight hover:underline"
          >
            {card.code && (
              <span className="mr-1 font-mono text-xs font-normal text-muted-foreground">
                {card.code}
              </span>
            )}
            {card.title}
          </button>
        ) : (
          <p className="text-sm font-medium leading-tight">
            {card.code && (
              <span className="mr-1 font-mono text-xs font-normal text-muted-foreground">
                {card.code}
              </span>
            )}
            {card.title}
          </p>
        )}
      </div>
      {/*
        Las etiquetas, en tono neutro. El color ya significa algo en esta
        tarjeta —el fondo rojo es bloqueada y el ámbar atrasada—, así que una
        etiqueta de color se leería como un estado. Se dibujan tres: la cuarta y
        siguientes se cuentan, porque una tarjeta que recorta en silencio miente
        sobre la tarea.
      */}
      <TagChips
        tags={card.tags}
        max={3}
        className="mt-1.5 flex flex-wrap items-center gap-1"
      />
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <PriorityMark value={card.priority} />
        {card.dueDate && (
          <span className={cn("text-xs", due ? DUE_TONE[due] : "")}>
            {formatDate(card.dueDate)}
          </span>
        )}
        {late > 0 && (
          <span
            className="rounded-full tone-warning px-1.5 text-xs font-medium tabular-nums"
            title={`Overdue by ${late} ${late === 1 ? "day" : "days"}`}
          >
            +{late} d
          </span>
        )}
      </div>
      {card.subtasks && (
        <SubtaskProgress
          subtasks={card.subtasks}
          declaredProgress={card.declaredProgress}
        />
      )}
      {card.blockerReason && (
        <p
          className="mt-2 flex items-start gap-1 text-xs text-[var(--tone-danger-fg)]"
          title={card.blockerReason}
        >
          <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span className="line-clamp-2">{card.blockerReason}</span>
        </p>
      )}
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <Link
          href={`/projects/${card.projectId}`}
          className="truncate hover:text-primary hover:underline"
        >
          {card.projectName}
        </Link>
        {card.ownerName && <span className="shrink-0">{card.ownerName}</span>}
      </div>
    </div>
  );
}

function DraggableCard({ card, onOpen }: { card: KanbanCard; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } =
    useDraggable({ id: card.id, disabled: !card.canMove });

  // El arrastre se activa sólo desde el asidero (`setActivatorNodeRef`), de
  // modo que el resto de la tarjeta queda libre para abrir la tarea con un
  // click. Antes toda la tarjeta era el asidero y no se podía clickear.
  const handleProps = card.canMove
    ? { ref: setActivatorNodeRef, ...listeners, ...attributes }
    : undefined;

  return (
    <div ref={setNodeRef} className={cn(isDragging && "opacity-40")}>
      <CardView
        card={card}
        onOpen={onOpen}
        handleProps={handleProps as Record<string, unknown> | undefined}
      />
    </div>
  );
}

/** Glosario de colores: sin esto el tinte de las tarjetas hay que adivinarlo. */
function Legend() {
  const items = [
    {
      label: "Blocked",
      hint: "Has an open blocker",
      className: "border-[var(--tone-danger-bd)] bg-[var(--tone-danger-bg)]",
    },
    {
      label: "Overdue",
      hint: "Past its due date",
      className: "border-[var(--tone-warning-bd)] bg-[var(--tone-warning-bg)]",
    },
  ];
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5" title={i.hint}>
          <span className={cn("size-3 rounded-sm border", i.className)} aria-hidden />
          {i.label}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <GripVertical className="size-3.5" aria-hidden />
        Drag from the dots; click the title to open the task
      </span>
    </div>
  );
}

function Column({
  status,
  cards,
  onOpen,
}: {
  status: TaskStatusName;
  cards: KanbanCard[];
  onOpen: (card: KanbanCard) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const overdue = cards.filter((c) => overdueDays(c) > 0).length;
  return (
    <div className="flex w-72 shrink-0 flex-col">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h3 className="truncate text-sm font-semibold">{TASK_STATUS_LABELS[status]}</h3>
        <div className="flex shrink-0 items-center gap-1.5">
          {overdue > 0 && (
            <span
              className="flex items-center gap-1 rounded-full tone-warning px-1.5 text-xs font-medium tabular-nums"
              title={`${overdue} ${overdue === 1 ? "overdue card" : "overdue cards"} in this column`}
            >
              <TriangleAlert className="size-3" aria-hidden />
              {overdue}
            </span>
          )}
          <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">
            {cards.length}
          </span>
        </div>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          "flex min-h-24 flex-1 flex-col gap-2 rounded-lg border border-dashed border-border p-2 transition-colors",
          isOver && "border-primary bg-primary/5"
        )}
      >
        {cards.map((c) => (
          <DraggableCard key={c.id} card={c} onOpen={() => onOpen(c)} />
        ))}
      </div>
    </div>
  );
}

export function KanbanBoard({
  columns,
  cards: initialCards,
  users,
}: {
  columns: TaskStatusName[];
  cards: KanbanCard[];
  /** Para elegir quién destraba, al bloquear una tarea. */
  users: Option[];
}) {
  const [cards, setCards] = useState(initialCards);
  // El tablero mantiene las tarjetas en estado local para poder moverlas de
  // columna al instante. Sin esto, cuando el servidor revalida (al editar una
  // tarea, tildar un criterio o bloquearla) el estado local quedaba con los
  // datos del primer render y la pantalla mostraba información vieja.
  const [serverCards, setServerCards] = useState(initialCards);
  if (serverCards !== initialCards) {
    setServerCards(initialCards);
    setCards(initialCards);
  }
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /** Tarjeta soltada en "Bloqueado", esperando que se cargue el motivo. */
  const [blocking, setBlocking] = useState<KanbanCard | null>(null);
  /** Tarjeta abierta con un click: primero se ve, después se edita. */
  const [viewing, setViewing] = useState<KanbanCard | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    const taskId = String(active.id);
    const newStatus = String(over.id);
    const card = cards.find((c) => c.id === taskId);
    if (!card || card.status === newStatus) return;

    setError(null);

    // Bloquear exige explicar por qué: la tarjeta no se mueve hasta que el
    // diálogo se confirma.
    if (newStatus === "BLOCKED") {
      setBlocking(card);
      return;
    }

    const prevStatus = card.status;
    setCards((cs) =>
      cs.map((c) =>
        c.id === taskId ? { ...c, status: newStatus, blockerReason: null } : c
      )
    );

    startTransition(async () => {
      const result = await moveTaskAction(taskId, newStatus);
      if (!result.ok) {
        // revertir en caso de error
        setCards((cs) =>
          cs.map((c) =>
            c.id === taskId
              ? { ...c, status: prevStatus, blockerReason: card.blockerReason }
              : c
          )
        );
        setError(result.message ?? "Could not move the task.");
      }
    });
  }

  function confirmBlock(input: BlockInput) {
    const card = blocking;
    if (!card) return;
    startTransition(async () => {
      const result = await blockTaskAction(card.id, input);
      if (result.ok) {
        setCards((cs) =>
          cs.map((c) =>
            c.id === card.id
              ? { ...c, status: "BLOCKED", blockerReason: input.description }
              : c
          )
        );
        setBlocking(null);
      } else {
        setError(result.message ?? "Could not block the task.");
        setBlocking(null);
      }
    });
  }

  const activeCard = activeId ? cards.find((c) => c.id === activeId) : null;

  return (
    <div>
      {error && (
        // Sin `role="alert"` el fallo al mover queda sólo en pantalla: quien
        // navega con lector de pantalla no se enteraba de que la tarjeta volvió
        // a su columna. No tiene que ver con cómo se mueve la tarjeta.
        <p
          role="alert"
          className="mb-3 rounded-md border tone-danger px-3 py-2 text-sm"
        >
          {error}
        </p>
      )}
      <Legend />
      {/*
        El `id` no es decorativo: sin él, dnd-kit numera el `aria-describedby`
        de cada tarjeta con un contador de módulo. En el servidor ese contador
        sobrevive entre requests (va 0, 1, 2…) mientras el cliente arranca
        siempre en 0, así que el HTML servido y el hidratado no coinciden y
        React tira un error de hidratación. Con un id fijo el atributo es el
        mismo en los dos lados.
      */}
      <DndContext
        id="kanban-board"
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((status) => (
            <Column
              key={status}
              status={status}
              cards={cards.filter((c) => c.status === status)}
              onOpen={setViewing}
            />
          ))}
        </div>
        <DragOverlay>
          {activeCard ? <CardView card={activeCard} dragging /> : null}
        </DragOverlay>
      </DndContext>

      {viewing && (
        <TaskPanelHost taskId={viewing.id} onClose={() => setViewing(null)} />
      )}

      {blocking && (
        <BlockTaskDialog
          open
          taskTitle={blocking.title}
          users={users}
          pending={pending}
          onCancel={() => setBlocking(null)}
          onConfirm={confirmBlock}
        />
      )}
    </div>
  );
}
