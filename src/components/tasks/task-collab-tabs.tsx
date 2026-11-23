"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bot, ExternalLink, History, Link2, Plus } from "lucide-react";
import { Markdown } from "@/components/shared/markdown";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Badge } from "@/components/ui/badge";
import { TASK_STATUS_LABELS, TASK_STATUS_TONE } from "@/config/enums";
import { formatDateTime } from "@/lib/dates";
import { MAX_SUBTASKS } from "@/config/tasks";
import type {
  ActivityVM,
  LinkVM,
  LogEntryVM,
  TaskDetail,
} from "@/modules/tasks/detail";

function Vacio({ text }: { text: string }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{text}</p>;
}

/**
 * La bitácora del asistente.
 *
 * No tiene formulario y es a propósito: sólo la escribe el agente, por el
 * servidor MCP. Un registro que un humano puede completar a mano deja de servir
 * para reconstruir qué hizo el agente y cuándo.
 *
 * Va de lo más nuevo a lo más viejo, al revés que la conversación: acá uno viene
 * a ver qué pasó último, no a seguir un hilo desde el principio.
 */
export function AgentLogTab({ entries }: { entries: LogEntryVM[] }) {
  if (entries.length === 0) {
    return (
      <Vacio text="The assistant has not logged anything about this task yet." />
    );
  }
  return (
    <div className="space-y-3">
      <p className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Bot className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          What the assistant decided and why. It is written from the MCP server and not edited: a wrong note is corrected with another one that says so. To talk, use <strong>Comments</strong>.
        </span>
      </p>
      {entries.map((e) => (
        <article key={e.id} className="rounded-md border border-border p-3">
          <header className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
            <Bot className="size-3.5" aria-hidden />
            <span className="font-medium text-foreground">
              {e.author.name ?? e.author.email}
            </span>
            <time dateTime={e.createdAt}>{formatDateTime(e.createdAt)}</time>
          </header>
          <Markdown text={e.content} className="text-sm leading-relaxed" />
        </article>
      ))}
    </div>
  );
}

/** El historial de cambios de la tarea, ya redactado por el servidor. */
export function ActivityTab({ entries }: { entries: ActivityVM[] }) {
  if (entries.length === 0) {
    return (
      <Vacio text="No changes recorded yet. They will show up here as the task is worked on." />
    );
  }
  return (
    <ul className="space-y-2">
      {entries.map((a) => (
        <li key={a.id} className="flex items-start gap-2 text-sm">
          <History
            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="min-w-0">
            {a.text}
            {/*
              Sin persona detrás se dice, no se disfraza: el texto ya arranca
              con "A process", y acá se refuerza para que nadie lo lea como si
              lo hubiera hecho alguien del equipo.
            */}
            {a.actorName === null && (
              <span className="ml-1.5 text-xs text-muted-foreground">
                · automatic
              </span>
            )}
            <time
              dateTime={a.createdAt}
              className="ml-1.5 text-xs text-muted-foreground"
            >
              {formatDateTime(a.createdAt)}
            </time>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Los enlaces de la tarea.
 *
 * Todavía no hay cómo sumar un archivo ni un enlace desde acá: la subida real de
 * archivos se está analizando. Mientras tanto, los enlaces se comparten en
 * Comments, y la solapa lo dice en vez de quedar vacía sin explicación. Lo que
 * ya tenga la tarea —por ejemplo, de una importación— se sigue listando.
 */
export function LinksTab({ links }: { links: LinkVM[] }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-md border border-dashed border-border px-3 py-2.5 text-sm">
        <Badge tone="info" className="shrink-0">
          Coming soon
        </Badge>
        <p className="text-muted-foreground">
          Attaching files here is on the way. For now, share links in{" "}
          <strong className="text-foreground">Comments</strong>.
        </p>
      </div>
      {links.length > 0 && (
        <ul className="space-y-2">
          {links.map((l) => (
            <li key={l.id} className="flex items-center gap-2 text-sm">
              <Link2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <a
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 truncate underline hover:no-underline"
              >
                {l.fileName?.trim() || l.url}
              </a>
              <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Con qué se relaciona la tarea.
 *
 * Padre y subtareas, que es lo que el modelo representa. Antes esta solapa
 * anunciaba también "dependencias", que no existen entre tareas —sólo entre
 * proyectos—: prometerlas era ofrecer algo que nunca iba a aparecer.
 */
/**
 * Alta de una subtarea con sólo el título.
 *
 * Es un campo y un botón, no un formulario: la subtarea se le ocurre a alguien
 * mirando la tarea, y pedirle los doce campos en ese momento es lo que hacía
 * que no la creara —el único camino era cerrar el panel, ir a la pantalla del
 * proyecto y buscar la fila en el árbol—. Lo demás se completa abriendo la
 * subtarea, que ya nace con la fase del padre.
 *
 * No abre un diálogo porque este panel **ya es** un diálogo: uno sobre otro
 * pelea el foco, vuelve ambigua la tecla Escape y tapa justamente la lista a la
 * que se está agregando.
 */
function AltaDeSubtarea({
  onCreate,
}: {
  onCreate: (title: string) => Promise<{ ok: boolean; message?: string }>;
}) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function crear() {
    const limpio = title.trim();
    if (!limpio) return;
    setError(null);
    startTransition(async () => {
      const result = await onCreate(limpio);
      if (result.ok) setTitle("");
      else setError(result.message ?? "Could not create the subtask.");
    });
  }

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <input
          value={title}
          disabled={pending}
          maxLength={300}
          aria-label="Subtask title"
          placeholder="Subtask title…"
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              crear();
            }
          }}
          className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        />
        <button
          type="button"
          disabled={pending || !title.trim()}
          onClick={crear}
          className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden />
          {pending ? "Creating…" : "Add"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-[var(--sem-red)]">
          {error}
        </p>
      )}
    </div>
  );
}

export function RelationsTab({
  parentId,
  parentTitle,
  subtasks,
  canEdit,
  onCreateSubtask,
}: {
  parentId: string | null;
  parentTitle: string | null;
  subtasks: TaskDetail["collab"]["subtasks"];
  canEdit: boolean;
  onCreateSubtask: (title: string) => Promise<{ ok: boolean; message?: string }>;
}) {
  /*
    El alta no se ofrece cuando la regla la va a rechazar: una subtarea es el
    último nivel del árbol, y una tarea admite MAX_SUBTASKS hijas. Es el mismo
    criterio que ya usa el menú del árbol del proyecto — la regla vive en el
    dominio y la interfaz no ofrece lo que va a fallar.
  */
  const puedeAgregar =
    canEdit && !parentId && subtasks.length < MAX_SUBTASKS;

  if (!parentId && subtasks.length === 0 && !puedeAgregar) {
    return (
      <Vacio text="This task neither hangs from another nor has subtasks." />
    );
  }
  return (
    <div className="space-y-4">
      {parentId && (
        <section>
          <h3 className="mb-1.5 text-xs font-medium uppercase text-muted-foreground">
            Hangs from
          </h3>
          <Link
            href={`/tasks?task=${parentId}`}
            className="text-sm underline hover:no-underline"
          >
            {parentTitle ?? "Parent task"}
          </Link>
        </section>
      )}
      {(subtasks.length > 0 || puedeAgregar) && (
        <section>
          <h3 className="mb-1.5 text-xs font-medium uppercase text-muted-foreground">
            Subtareas ({subtasks.length})
          </h3>
          {subtasks.length > 0 ? (
            <ul className="space-y-1.5">
              {subtasks.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <EnumBadge
                    value={t.status as keyof typeof TASK_STATUS_LABELS}
                    labels={TASK_STATUS_LABELS}
                    tones={TASK_STATUS_TONE}
                  />
                  <Link
                    href={`/tasks?task=${t.id}`}
                    className="min-w-0 truncate underline hover:no-underline"
                  >
                    {t.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No subtasks yet.
            </p>
          )}
          {puedeAgregar && <AltaDeSubtarea onCreate={onCreateSubtask} />}
          {canEdit && !parentId && subtasks.length >= MAX_SUBTASKS && (
            <p className="mt-2 text-xs text-muted-foreground">
              Reached the maximum of {MAX_SUBTASKS} subtasks.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
