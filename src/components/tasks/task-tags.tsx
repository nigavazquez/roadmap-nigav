"use client";

import { useId, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MAX_TAG_NAME, MAX_TASK_TAGS } from "@/config/tasks";
import { tagSlug } from "@/lib/tags";
import type { Option } from "@/modules/projects/form-values";

export interface TagChip {
  name: string;
  slug: string;
}

/**
 * Las etiquetas de una tarea: se ven, se agregan escribiendo y se quitan.
 *
 * El alta es por tipeo, como en Azure DevOps: no hay que pedirle a nadie que dé
 * de alta una etiqueta antes de usarla. Lo que evita que el catálogo se parta en
 * grafías es la normalización del dominio, no un candado en la interfaz; acá
 * sólo se usa `tagSlug` para no ofrecer agregar algo que ya está puesto.
 *
 * El autocompletado es un `datalist` nativo y no una lista propia. Es una
 * decisión de accesibilidad y de contexto: este control vive dentro de un modal,
 * y una lista flotante propia pelea el foco con el diálogo, se recorta contra su
 * borde y hay que reimplementarle el recorrido con flechas. El `datalist` ya
 * viene navegable con teclado, lo dibuja el navegador por encima de todo, y
 * respeta el orden en que se le pasan las opciones —que es el del catálogo: las
 * más usadas primero—.
 *
 * Los chips van en tono neutro a propósito. El color significa algo en esta
 * aplicación —rojo es bloqueada, ámbar es atrasada— y una etiqueta con color
 * propio se leería como un estado.
 */
export function TaskTags({
  tags,
  catalog,
  canEdit,
  onSave,
}: {
  tags: TagChip[];
  /** Catálogo del alcance para autocompletar: `label` es el nombre. */
  catalog: Option[];
  canEdit: boolean;
  /** Recibe el juego completo de nombres. Devuelve el error si no se pudo. */
  onSave: (names: string[]) => Promise<{ ok: boolean; message?: string }>;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const puestos = new Set(tags.map((t) => t.slug));
  const lleno = tags.length >= MAX_TASK_TAGS;

  function guardar(names: string[]) {
    setError(null);
    startTransition(async () => {
      const result = await onSave(names);
      if (!result.ok) setError(result.message ?? "Could not save.");
    });
  }

  function agregar() {
    const nombre = draft.trim();
    if (!nombre) return;
    // Ya puesta: se limpia el campo en vez de mandar un guardado que no cambia
    // nada. Es el caso de elegir del autocompletado algo que ya estaba.
    if (puestos.has(tagSlug(nombre))) {
      setDraft("");
      return;
    }
    if (lleno) {
      setError(`A task allows at most ${MAX_TASK_TAGS} tags.`);
      return;
    }
    setDraft("");
    guardar([...tags.map((t) => t.name), nombre]);
  }

  function quitar(slug: string) {
    guardar(tags.filter((t) => t.slug !== slug).map((t) => t.name));
  }

  // Lo que ya está puesto no se ofrece: elegirlo no haría nada.
  const sugerencias = catalog.filter((o) => !puestos.has(o.value));

  if (!canEdit) {
    if (tags.length === 0) {
      return <span className="text-sm text-muted-foreground">No tags.</span>;
    }
    return (
      <ul className="flex flex-wrap gap-1">
        {tags.map((t) => (
          <li key={t.slug}>
            <Badge>{t.name}</Badge>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-1.5">
      <ul className="flex flex-wrap gap-1">
        {tags.map((t) => (
          <li key={t.slug}>
            <Badge className="pr-1">
              {t.name}
              <button
                type="button"
                disabled={pending}
                onClick={() => quitar(t.slug)}
                aria-label={`Remove tag ${t.name}`}
                className="rounded-full p-0.5 transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <X className="size-3" aria-hidden />
              </button>
            </Badge>
          </li>
        ))}
      </ul>

      <input
        ref={inputRef}
        list={listId}
        value={draft}
        disabled={pending || lleno}
        maxLength={MAX_TAG_NAME}
        placeholder={lleno ? `Max ${MAX_TASK_TAGS}` : "Add tag…"}
        aria-label="Add tag"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            agregar();
          }
          // La coma cierra la etiqueta: es como se pegan varias de una lista.
          if (e.key === ",") {
            e.preventDefault();
            agregar();
          }
        }}
        onBlur={agregar}
        className="h-7 w-full rounded-md border border-input bg-background px-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      />
      <datalist id={listId}>
        {sugerencias.map((o) => (
          <option key={o.value} value={o.label} />
        ))}
      </datalist>

      {error && (
        <p role="alert" className="text-xs text-[var(--sem-red)]">
          {error}
        </p>
      )}
    </div>
  );
}

/** Sólo lectura, para el listado y la tarjeta del tablero. */
export function TagChips({
  tags,
  max,
  className,
}: {
  tags: TagChip[];
  /** Cuántas se dibujan antes de contar el resto. */
  max?: number;
  className?: string;
}) {
  if (tags.length === 0) return null;
  const visibles = max ? tags.slice(0, max) : tags;
  const resto = tags.length - visibles.length;
  return (
    <ul className={className ?? "flex flex-wrap items-center gap-1"}>
      {visibles.map((t) => (
        <li key={t.slug}>
          <span className="inline-block max-w-[10rem] truncate rounded-full border border-border bg-muted px-1.5 py-0.5 text-[11px] leading-tight text-muted-foreground">
            {t.name}
          </span>
        </li>
      ))}
      {resto > 0 && (
        <li>
          {/*
            El resto se cuenta en vez de recortarse en silencio: una tarjeta que
            muestra tres de siete etiquetas y no lo dice miente sobre la tarea.
          */}
          <span
            className="text-[11px] text-muted-foreground"
            title={tags
              .slice(visibles.length)
              .map((t) => t.name)
              .join(", ")}
          >
            +{resto}
          </span>
        </li>
      )}
    </ul>
  );
}
