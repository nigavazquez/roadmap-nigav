"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { filterHref, isFilterActive, type FilterParams } from "@/lib/filters";
import { cn } from "@/lib/utils";

/**
 * La barra de filtros de las secciones.
 *
 * Antes cada pantalla traía su propio formulario GET con un botón "Filtrar":
 * elegir un valor no hacía nada hasta confirmarlo, y como el formulario sólo
 * manda sus propios campos, confirmar borraba en silencio el orden de la tabla
 * y la escala del Gantt. Acá elegir es filtrar, y el resto de la dirección se
 * conserva.
 *
 * Decisiones que vale la pena no volver a discutir:
 *
 *   · Los selectores y las casillas aplican al instante; el texto espera a que
 *     dejes de escribir. Un viaje al servidor por tecla no lo aguanta nadie.
 *   · Elegir empuja historia (el "atrás" deshace el filtro), escribir la
 *     reemplaza (si no, "atrás" recorrería letra por letra).
 *   · Sin JavaScript el formulario sigue siendo un GET normal a la misma
 *     sección, con lo no filtrable puesto en campos ocultos.
 */

export type FilterOption = { value: string; label: string };

export type FilterField =
  | {
      kind: "search";
      name: string;
      /** Nombre accesible: los selectores no tienen etiqueta visible. */
      label: string;
      placeholder?: string;
      className?: string;
    }
  | {
      kind: "select";
      name: string;
      label: string;
      options: FilterOption[];
      /** Texto de la opción vacía ("All projects"). Sin esto no hay opción vacía. */
      all?: string;
      /**
       * Valor efectivo cuando la URL no dice nada: el roadmap en curso, el
       * sprint de hoy. Lo resuelve el servidor y la barra sólo lo muestra.
       */
      value?: string;
      /** Filtros que dejan de tener sentido al cambiar éste (la fase depende del proyecto). */
      clears?: string[];
      className?: string;
    }
  | {
      /**
       * Persona: la lista corta son los del squad y el resto aparece al
       * escribir. Un `<select>` con toda la organización no servía ni para
       * encontrar rápido a los de siempre ni para dar con alguien de afuera.
       */
      kind: "person";
      name: string;
      label: string;
      /** Texto sin nadie elegido, y opción para volver a eso. */
      all: string;
      /** Los del squad: lo que se ve al abrir. */
      members: FilterOption[];
      /** El resto: sólo por búsqueda. */
      others: FilterOption[];
      /** Encabezado del grupo del squad (su nombre). */
      membersLabel?: string;
      /** Opciones propias del filtro, arriba de las personas ("No owner"). */
      pinned?: FilterOption[];
      className?: string;
    }
  | {
      /**
       * Varios valores a la vez, en casillas dentro de un menú.
       *
       * Existe porque un `<select>` deja elegir uno y hay recortes que no son
       * de uno: mirar dos sprints juntos —el que cierra y el que abre— es la
       * pregunta normal en una transición, y con un solo valor había que
       * mirarlos por separado y sumar de memoria.
       *
       * En la URL viaja como una lista separada por comas, así que un enlace
       * viejo con un solo valor sigue siendo válido: es una lista de uno.
       */
      kind: "multi";
      name: string;
      label: string;
      options: FilterOption[];
      /** Texto y significado de "nada tildado": sin recorte. */
      all: string;
      /** Opciones propias del filtro, arriba de las demás ("Backlog"). */
      pinned?: FilterOption[];
      /** Lo que vale cuando la URL no dice nada. Lo resuelve el servidor. */
      value?: string;
      className?: string;
    }
  | { kind: "toggle"; name: string; label: string };

export function FilterBar({
  path,
  params,
  fields,
  className,
}: {
  /** Sección a la que se navega, sin query. */
  path: string;
  /** Los `searchParams` de la página, tal cual. */
  params: FilterParams;
  fields: FilterField[];
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const apply = (patch: FilterParams, mode: "push" | "replace" = "push") => {
    const href = filterHref(path, params, patch);
    startTransition(() => {
      router[mode](href);
    });
  };

  const names = fields.map((f) => f.name);
  const active = names.filter((n) => isFilterActive(params, n)).length;

  /** Limpiar es limpiar los filtros; el orden de la tabla no es un filtro. */
  const clearAll = () =>
    apply(Object.fromEntries(names.map((n) => [n, undefined])));

  return (
    <form
      className={cn("mb-4 flex flex-wrap items-end gap-2", className)}
      action={path}
      onSubmit={(e) => e.preventDefault()}
      aria-busy={pending}
    >
      {/* Sin JS el formulario manda sólo sus campos: lo demás viaja acá. */}
      {Object.entries(params)
        .filter(([k, v]) => v && k !== "page" && !names.includes(k))
        .map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}

      {fields.map((field) => {
        if (field.kind === "search") {
          return (
            <SearchField
              key={field.name}
              field={field}
              value={params[field.name] ?? ""}
              onCommit={(next) =>
                apply({ [field.name]: next || undefined }, "replace")
              }
            />
          );
        }

        if (field.kind === "person") {
          return (
            <Combobox
              key={field.name}
              name={field.name}
              ariaLabel={field.label}
              className={field.className}
              value={params[field.name] ?? ""}
              placeholder={field.all}
              emptyLabel={field.all}
              groups={[
                ...(field.pinned?.length
                  ? [{ options: field.pinned }]
                  : []),
                { label: field.membersLabel, options: field.members },
                {
                  label: "Other people",
                  options: field.others,
                  onlyWhenSearching: true,
                },
              ]}
              onChange={(next) => apply({ [field.name]: next || undefined })}
            />
          );
        }

        if (field.kind === "multi") {
          return (
            <MultiSelectField
              key={field.name}
              field={field}
              value={params[field.name] ?? field.value ?? ""}
              onChange={(next) => apply({ [field.name]: next || undefined })}
            />
          );
        }

        if (field.kind === "toggle") {
          const on = params[field.name] === "1";
          return (
            <label
              key={field.name}
              className="flex h-9 items-center gap-1.5 text-sm"
            >
              <input
                type="checkbox"
                name={field.name}
                value="1"
                checked={on}
                onChange={(e) =>
                  apply({ [field.name]: e.target.checked ? "1" : undefined })
                }
                className="size-4 accent-[var(--primary)]"
              />
              {field.label}
            </label>
          );
        }

        const value = params[field.name] ?? field.value ?? "";
        return (
          <Select
            key={field.name}
            name={field.name}
            aria-label={field.label}
            value={value}
            className={field.className}
            onChange={(e) =>
              apply({
                [field.name]: e.target.value,
                // Elegir otro roadmap deja huérfano al proyecto elegido, y con
                // él a la fase: se van juntos o el recorte no devuelve nada.
                ...Object.fromEntries(
                  (field.clears ?? []).map((n) => [n, undefined])
                ),
              })
            }
          >
            {field.all !== undefined && <option value="">{field.all}</option>}
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        );
      })}

      {/* Sin JS no hay cambio al elegir: el botón es el que aplica. */}
      <noscript>
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
      </noscript>

      {active > 0 && (
        <Button type="button" variant="ghost" onClick={clearAll}>
          {active > 1 ? `Limpiar (${active})` : "Limpiar"}
        </Button>
      )}

      <span
        className="flex h-9 items-center text-muted-foreground"
        aria-live="polite"
      >
        {pending && (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden />
            <span className="sr-only">Updating results…</span>
          </>
        )}
      </span>
    </form>
  );
}

/**
 * Buscador con espera: escribir no dispara una consulta por tecla, y lo que se
 * ve mientras tanto es lo tipeado, no lo que devolvió el servidor.
 */
function SearchField({
  field,
  value,
  onCommit,
}: {
  field: Extract<FilterField, { kind: "search" }>;
  value: string;
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // La URL puede cambiar sin pasar por el teclado: "Limpiar", el botón "atrás".
  // Se ajusta durante el render y no en un efecto, que sería un render de más.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  const commit = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    onCommit(next);
  };

  return (
    <div className={cn("relative min-w-52 flex-1", field.className)}>
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        name={field.name}
        aria-label={field.label}
        value={draft}
        placeholder={field.placeholder}
        className="pl-8"
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => commit(next), 350);
        }}
        onKeyDown={(e) => {
          // Enter no espera: quien lo aprieta ya terminó de escribir.
          if (e.key !== "Enter") return;
          e.preventDefault();
          commit(draft);
        }}
      />
    </div>
  );
}

/**
 * Casillas dentro de un menú, para elegir varios.
 *
 * El disparador resume en lugar de enumerar: con uno tildado dice su nombre,
 * con varios dice cuántos. Enumerar veintiséis sprints en un botón lo estiraba
 * hasta tapar el resto de la barra.
 *
 * `all` no es una opción tildable sino el estado de "ninguna tildada". Tenerlo
 * como casilla obligaba a decidir qué pasa si alguien tilda «todos» y además un
 * sprint, y no hay respuesta buena a eso.
 */
function MultiSelectField({
  field,
  value,
  onChange,
}: {
  field: Extract<FilterField, { kind: "multi" }>;
  value: string;
  onChange: (next: string) => void;
}) {
  /*
    «all» se sigue aceptando y significa lo mismo que la lista vacía: los
    enlaces guardados de cuando esto era un `<select>` lo llevan escrito.
  */
  const elegidos = value
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v && v !== "all");

  const todas = [...(field.pinned ?? []), ...field.options];
  const alternar = (v: string) => {
    const next = elegidos.includes(v)
      ? elegidos.filter((x) => x !== v)
      : [...elegidos, v];
    /*
      Se ordena como la lista y no por orden de tildado: así dos personas que
      eligen lo mismo comparten el mismo enlace, que es lo que hace que un
      filtro se pueda pegar en un mensaje.
    */
    const orden = todas.map((o) => o.value);
    onChange(next.sort((a, b) => orden.indexOf(a) - orden.indexOf(b)).join(","));
  };

  const etiqueta =
    elegidos.length === 0
      ? field.all
      : elegidos.length === 1
        ? (todas.find((o) => o.value === elegidos[0])?.label ?? elegidos[0])
        : `${elegidos.length} selected`;

  return (
    <>
      {/* Sin JS el recorte viaja igual: el menú no es un campo del formulario. */}
      <input type="hidden" name={field.name} value={elegidos.join(",")} />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={field.label}
          className={cn(
            "flex h-9 items-center justify-between gap-2 rounded-md border border-border bg-background px-3 text-sm",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            field.className
          )}
        >
          <span className="truncate">{etiqueta}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          {elegidos.length > 0 && (
            <>
              <DropdownMenuItem onSelect={() => onChange("")}>
                {field.all}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {todas.map((o) => (
            <DropdownMenuCheckboxItem
              key={o.value}
              checked={elegidos.includes(o.value)}
              /*
                El menú no se cierra al tildar: elegir varios de a uno con el
                menú cerrándose en cada tilde es el recorte hecho a la fuerza.
              */
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => alternar(o.value)}
            >
              {o.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
