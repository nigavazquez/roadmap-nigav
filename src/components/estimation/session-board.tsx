"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/shared/field";
import { useActionToast, useToast } from "@/components/ui/toast";
import { initialActionState } from "@/lib/action-state";
import {
  castVoteAction,
  closeSessionAction,
  openSessionAction,
  revealSessionAction,
} from "@/modules/estimation/session-actions";
import type { BoardTask } from "@/modules/estimation/session-queries";
import { ESTIMATION_GAP_RATIO } from "@/config/demand";

/** Escala de poker. La sucesión abierta es la forma de decir «no tengo idea». */
const CARTAS = [1, 2, 3, 5, 8, 13, 21, 34, 55];

function mediana(values: number[]): number | null {
  if (values.length === 0) return null;
  const o = [...values].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 === 1 ? o[m] : (o[m - 1] + o[m]) / 2;
}

export function SessionBoard({
  itemId,
  sessionId,
  tasks,
  revelada,
  cerrada,
  puedeCerrar,
}: {
  itemId: string;
  sessionId: string;
  tasks: BoardTask[];
  revelada: boolean;
  cerrada: boolean;
  puedeCerrar: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  /** Lo acordado, por tarea. Arranca en la mediana de lo votado. */
  const [acordado, setAcordado] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      tasks.map((t) => {
        const votos = t.votos
          .map((v) => v.hours)
          .filter((h): h is number => h != null);
        const sugerido = t.acordado ?? mediana(votos);
        return [t.id, sugerido != null ? String(sugerido) : ""];
      })
    )
  );
  const [motivos, setMotivos] = useState<Record<string, string>>({});

  const votar = (taskId: string, hours: number) => {
    startTransition(async () => {
      const r = await castVoteAction(itemId, sessionId, taskId, hours);
      toast(r.message ?? "");
      router.refresh();
    });
  };

  const cerrar = () => {
    const agreed = tasks.map((t) => ({
      proposedTaskId: t.id,
      agreedHours: Number(acordado[t.id] ?? 0),
      gapReason: motivos[t.id] ?? null,
    }));
    startTransition(async () => {
      const r = await closeSessionAction(itemId, sessionId, agreed);
      toast(r.message ?? "");
      router.refresh();
    });
  };

  const total = tasks.reduce((sum, t) => sum + (Number(acordado[t.id]) || 0), 0);

  return (
    <div className="space-y-3">
      {tasks.map((t) => {
        const votos = t.votos
          .map((v) => v.hours)
          .filter((h): h is number => h != null);
        const med = mediana(votos);
        const valor = Number(acordado[t.id]) || 0;
        /* La brecha se calcula en vivo para que el motivo aparezca al escribir,
           no al intentar cerrar y que el servidor lo rechace. */
        const brecha =
          t.agentHours && valor > 0
            ? valor >= t.agentHours * ESTIMATION_GAP_RATIO ||
              valor <= t.agentHours / ESTIMATION_GAP_RATIO
            : false;

        return (
          <div
            key={t.id}
            className={`rounded-lg border border-border bg-card p-4 ${
              t.parentId ? "ml-8" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.description}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {t.miVoto != null && (
                  <Badge tone="info">You voted {t.miVoto} h</Badge>
                )}
                <span className="text-xs text-muted-foreground">
                  {t.votos.length} vote{t.votos.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            {!cerrada && !revelada && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {CARTAS.map((h) => (
                  <Button
                    key={h}
                    size="sm"
                    variant={t.miVoto === h ? "secondary" : "outline"}
                    disabled={pending}
                    onClick={() => votar(t.id, h)}
                  >
                    {h}
                  </Button>
                ))}
              </div>
            )}

            {revelada && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {t.votos.map((v) => (
                    <Badge key={v.userId} tone="neutral">
                      {v.quien}: {v.hours} h
                    </Badge>
                  ))}
                  {med != null && (
                    <span className="text-xs text-muted-foreground">
                      median {med} h
                    </span>
                  )}
                  {t.agentHours != null && (
                    <Badge tone="warning">Agent: {t.agentHours} h</Badge>
                  )}
                </div>

                {!cerrada && puedeCerrar && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Agreed hours" htmlFor={`h-${t.id}`}>
                      <Input
                        id={`h-${t.id}`}
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={acordado[t.id] ?? ""}
                        onChange={(e) =>
                          setAcordado({ ...acordado, [t.id]: e.target.value })
                        }
                      />
                    </Field>
                    {brecha && (
                      <Field
                        label="Why it differs from the proposal"
                        htmlFor={`m-${t.id}`}
                        required
                        hint="The difference is more than double or less than half."
                      >
                        <Input
                          id={`m-${t.id}`}
                          value={motivos[t.id] ?? ""}
                          onChange={(e) =>
                            setMotivos({ ...motivos, [t.id]: e.target.value })
                          }
                        />
                      </Field>
                    )}
                  </div>
                )}

                {cerrada && t.acordado != null && (
                  <p className="text-sm">
                    <span className="font-semibold tabular-nums">
                      {t.acordado} h
                    </span>{" "}
                    <span className="text-xs text-muted-foreground">
                      agreed
                    </span>
                    {t.gapReason && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        · {t.gapReason}
                      </span>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}

      {revelada && !cerrada && puedeCerrar && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-4 py-3">
          <span className="text-sm">
            Agreed total:{" "}
            <span className="font-semibold tabular-nums">{total} h</span>
          </span>
          <Button onClick={cerrar} disabled={pending || total <= 0}>
            <Check /> Close estimation
          </Button>
        </div>
      )}
    </div>
  );
}

/** Formulario para sumar una tarea al desglose, mientras no haya agente. */
export function AddTaskForm({
  itemId,
  parents,
}: {
  itemId: string;
  parents: { id: string; title: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [parentId, setParentId] = useState("");

  const agregar = () => {
    if (!title.trim()) return;
    const fd = new FormData();
    fd.set("title", title);
    if (parentId) fd.set("parentId", parentId);
    startTransition(async () => {
      const { addProposedTaskAction } = await import(
        "@/modules/estimation/session-actions"
      );
      const r = await addProposedTaskAction(itemId, { ok: false }, fd);
      toast(r.message ?? "");
      if (r.ok) setTitle("");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-border p-3">
      <div className="min-w-56 flex-1">
        <Field label="Task" htmlFor="nueva-tarea">
          <Input
            id="nueva-tarea"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs doing"
          />
        </Field>
      </div>
      {parents.length > 0 && (
        <div className="min-w-48">
          <Field label="Hangs from" htmlFor="parent">
            <select
              id="parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="">Top-level task</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <Button onClick={agregar} disabled={pending || !title.trim()}>
        <Plus /> Add
      </Button>
    </div>
  );
}

/**
 * Abrir la sesión. Es un botón cliente y no un `<form action>` suelto porque las
 * acciones de este repo devuelven `ActionState`, que es lo que alimenta el aviso.
 */
export function OpenSessionButton({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    openSessionAction.bind(null, itemId),
    initialActionState
  );
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  return (
    <form action={formAction}>
      <input type="hidden" name="method" value="POKER" />
      <Button type="submit" disabled={pending}>
        {pending ? "Opening…" : "Open estimation session"}
      </Button>
    </form>
  );
}

/** Dar vuelta las cartas: el único momento en que los votos ajenos se sirven. */
export function RevealButton({
  itemId,
  sessionId,
}: {
  itemId: string;
  sessionId: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    revealSessionAction.bind(null, itemId, sessionId),
    initialActionState
  );
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  return (
    <form action={formAction} className="flex justify-end">
      <Button type="submit" variant="outline" disabled={pending}>
        <Eye /> {pending ? "Revealing…" : "Reveal the votes"}
      </Button>
    </form>
  );
}
