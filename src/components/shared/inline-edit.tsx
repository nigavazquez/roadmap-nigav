"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { Loader2, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";

export type InlineSaveResult = { ok: boolean; message?: string };
type Save = (next: string) => Promise<InlineSaveResult>;

/**
 * Campo que se edita donde se lee.
 *
 * La idea es sacar el paso intermedio: hasta ahora ver una tarea y cambiarle un
 * dato eran dos pantallas distintas, y para corregir una fecha había que abrir
 * un formulario con los doce campos. Acá cada dato se toca solo.
 *
 * Tres reglas comunes a todos los controles de este archivo:
 *
 *   · Escape cancela y deja el valor que había. Enter confirma (en el texto
 *     largo, Ctrl/Cmd+Enter, porque ahí Enter es un renglón nuevo).
 *   · Guardar sin cambios no llama al servidor: cerrar un campo que se abrió
 *     por accidente no tiene que escribir ni quedar en la auditoría.
 *   · Lo que se muestra después de guardar es lo que devolvió el servidor, no
 *     lo que se tipeó. El dominio deriva cosas al escribir —el sprint sale de
 *     la fecha fin, las horas del cambio de estado— y mostrar el borrador
 *     dejaría la pantalla diciendo algo distinto de lo que quedó guardado.
 */
function useInlineField(value: string, onSave: Save) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setDraft(value);
    setError(null);
    setEditing(true);
  }

  function cancel() {
    setDraft(value);
    setError(null);
    setEditing(false);
  }

  function commit(next: string) {
    if (next === value) {
      cancel();
      return;
    }
    startTransition(async () => {
      const result = await onSave(next);
      if (result.ok) {
        setError(null);
        setEditing(false);
      } else {
        setError(result.message ?? "Could not save.");
      }
    });
  }

  return { editing, draft, setDraft, error, pending, open, cancel, commit };
}

/** Lo que se ve cuando el campo no está abierto: el valor y un lápiz al pasar. */
function ReadView({
  onOpen,
  empty,
  pending,
  className,
  children,
}: {
  onOpen: () => void;
  empty?: boolean;
  pending?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group/inline -mx-1.5 flex w-full items-start gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        pending && "opacity-60",
        className
      )}
    >
      <span className={cn("min-w-0 flex-1", empty && "text-muted-foreground")}>
        {children}
      </span>
      {pending ? (
        <Loader2 className="mt-0.5 size-3 shrink-0 animate-spin text-muted-foreground" aria-hidden />
      ) : (
        <Pencil
          className="mt-0.5 size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/inline:opacity-100"
          aria-hidden
        />
      )}
    </button>
  );
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-1 text-xs text-[var(--sem-red)]">
      {error}
    </p>
  );
}

const CONTROL =
  "w-full rounded-md border border-input bg-background px-2 py-1 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/* ========================= Texto de un renglón ========================= */

export function InlineText({
  value,
  onSave,
  canEdit,
  placeholder = "Not set",
  readClassName,
  inputClassName,
  ariaLabel,
}: {
  value: string;
  onSave: Save;
  canEdit: boolean;
  placeholder?: string;
  readClassName?: string;
  inputClassName?: string;
  ariaLabel: string;
}) {
  const f = useInlineField(value, onSave);

  if (!canEdit) {
    return (
      <span className={cn(!value && "text-muted-foreground", readClassName)}>
        {value || placeholder}
      </span>
    );
  }

  if (!f.editing) {
    return (
      <>
        <ReadView onOpen={f.open} empty={!value} pending={f.pending} className={readClassName}>
          {value || placeholder}
        </ReadView>
        <ErrorText error={f.error} />
      </>
    );
  }

  return (
    <>
      <input
        autoFocus
        aria-label={ariaLabel}
        value={f.draft}
        disabled={f.pending}
        className={cn(CONTROL, inputClassName)}
        onChange={(e) => f.setDraft(e.target.value)}
        onBlur={() => f.commit(f.draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); f.commit(f.draft); }
          if (e.key === "Escape") { e.preventDefault(); f.cancel(); }
        }}
      />
      <ErrorText error={f.error} />
    </>
  );
}

/* ============================ Texto largo ============================ */

export function InlineTextarea({
  value,
  onSave,
  canEdit,
  placeholder = "Not set",
  rows = 8,
  ariaLabel,
  hint,
  children,
}: {
  value: string;
  onSave: Save;
  canEdit: boolean;
  placeholder?: string;
  rows?: number;
  ariaLabel: string;
  hint?: string;
  /** Cómo se ve el valor en lectura (por ejemplo, Markdown ya renderizado). */
  children: ReactNode;
}) {
  const f = useInlineField(value, onSave);

  if (!canEdit) {
    return <>{value ? children : <p className="text-sm text-muted-foreground">{placeholder}</p>}</>;
  }

  if (!f.editing) {
    return (
      <>
        <ReadView onOpen={f.open} empty={!value} pending={f.pending}>
          {value ? children : <span className="text-sm">{placeholder}</span>}
        </ReadView>
        <ErrorText error={f.error} />
      </>
    );
  }

  return (
    <div className="space-y-2">
      <textarea
        autoFocus
        aria-label={ariaLabel}
        rows={rows}
        value={f.draft}
        disabled={f.pending}
        className={cn(CONTROL, "resize-y font-mono text-xs leading-relaxed")}
        onChange={(e) => f.setDraft(e.target.value)}
        onKeyDown={(e) => {
          // Enter escribe un renglón: acá confirmar es explícito. Se deja
          // Ctrl/Cmd+Enter para quien no quiere soltar el teclado.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            f.commit(f.draft);
          }
          if (e.key === "Escape") { e.preventDefault(); f.cancel(); }
        }}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={f.pending}
          onClick={() => f.commit(f.draft)}
          className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {f.pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={f.pending}
          onClick={f.cancel}
          className="rounded-md border border-border px-3 py-1 text-xs transition-colors hover:bg-muted disabled:opacity-60"
        >
          Cancel
        </button>
        <span className="text-xs text-muted-foreground">
          {hint ?? "Markdown. ⌘/Ctrl+Enter guarda, Esc cancela."}
        </span>
      </div>
      <ErrorText error={f.error} />
    </div>
  );
}

/* ============================== Elección ============================== */

export function InlineSelect({
  value,
  options,
  onSave,
  canEdit,
  emptyLabel = "Unassigned",
  ariaLabel,
  /** Cómo se ve el valor elegido en lectura (una insignia, por ejemplo). */
  renderValue,
}: {
  value: string;
  options: { value: string; label: string }[];
  onSave: Save;
  canEdit: boolean;
  emptyLabel?: string;
  ariaLabel: string;
  renderValue?: (value: string, label: string | null) => ReactNode;
}) {
  const f = useInlineField(value, onSave);
  // Elegir una opción dispara `change` y acto seguido `blur`. Sin esta marca el
  // blur cancelaría lo que el change acaba de mandar a guardar, y el panel
  // volvería a mostrar el valor viejo mientras el servidor escribe el nuevo.
  const committing = useRef(false);
  const label = options.find((o) => o.value === value)?.label ?? null;
  const shown = renderValue ? renderValue(value, label) : (label ?? emptyLabel);

  if (!canEdit) return <>{shown}</>;

  if (!f.editing) {
    return (
      <>
        <ReadView onOpen={f.open} empty={!label && !renderValue} pending={f.pending}>
          {shown}
        </ReadView>
        <ErrorText error={f.error} />
      </>
    );
  }

  return (
    <>
      <select
        autoFocus
        aria-label={ariaLabel}
        value={f.draft}
        disabled={f.pending}
        className={cn(CONTROL, "cursor-pointer")}
        onChange={(e) => {
          committing.current = true;
          f.setDraft(e.target.value);
          f.commit(e.target.value);
        }}
        onBlur={() => {
          if (committing.current) committing.current = false;
          else f.cancel();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.preventDefault(); f.cancel(); }
        }}
      >
        <option value="">{emptyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ErrorText error={f.error} />
    </>
  );
}

/* ========================= Fecha y número ========================= */

export function InlineInput({
  value,
  onSave,
  canEdit,
  type,
  step,
  min,
  max,
  placeholder = "—",
  format,
  ariaLabel,
}: {
  value: string;
  onSave: Save;
  canEdit: boolean;
  type: "date" | "number";
  step?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  /** Cómo se muestra el valor crudo en lectura (fecha local, "12 h"). */
  format?: (value: string) => ReactNode;
  ariaLabel: string;
}) {
  const f = useInlineField(value, onSave);
  const shown = value ? (format ? format(value) : value) : placeholder;

  if (!canEdit) {
    return <span className={cn(!value && "text-muted-foreground")}>{shown}</span>;
  }

  if (!f.editing) {
    return (
      <>
        <ReadView onOpen={f.open} empty={!value} pending={f.pending}>
          {shown}
        </ReadView>
        <ErrorText error={f.error} />
      </>
    );
  }

  return (
    <>
      <input
        autoFocus
        aria-label={ariaLabel}
        type={type}
        step={step}
        min={min}
        max={max}
        value={f.draft}
        disabled={f.pending}
        className={cn(CONTROL, "tabular-nums")}
        onChange={(e) => f.setDraft(e.target.value)}
        onBlur={() => f.commit(f.draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); f.commit(f.draft); }
          if (e.key === "Escape") { e.preventDefault(); f.cancel(); }
        }}
      />
      <ErrorText error={f.error} />
    </>
  );
}
