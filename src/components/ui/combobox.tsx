"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Selector de una opción entre muchas, con búsqueda.
 *
 * Existe por el caso de los responsables: la lista útil son los pocos que están
 * en el squad del roadmap, pero a veces hay que apuntar a alguien de afuera y
 * un `<select>` con toda la organización adentro no sirve para ninguna de las
 * dos cosas. Acá lo habitual se ve al abrir y el resto aparece al escribir.
 *
 * Los grupos con `onlyWhenSearching` no se muestran hasta que hay algo tipeado:
 * son la salida de excepción, no una lista para recorrer con la rueda.
 */

export type ComboOption = { value: string; label: string };

export type ComboGroup = {
  label?: string;
  options: ComboOption[];
  /** Sólo aparece con texto escrito. */
  onlyWhenSearching?: boolean;
};

/** Compara sin acentos ni mayúsculas: "muñoz" encuentra a "Muñoz" y a "Munoz". */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function Combobox({
  value,
  onChange,
  groups,
  placeholder,
  emptyLabel,
  ariaLabel,
  name,
  className,
}: {
  /** Valor elegido; `""` es "ninguno". */
  value: string;
  onChange: (value: string) => void;
  groups: ComboGroup[];
  placeholder: string;
  /** Texto de la opción que vuelve a "ninguno". Sin esto no se puede vaciar desde la lista. */
  emptyLabel?: string;
  ariaLabel: string;
  /** Se escribe en un campo oculto, para que el valor viaje si el formulario se manda. */
  name?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapper = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = groups
    .flatMap((g) => g.options)
    .find((o) => o.value === value);

  const q = normalize(query.trim());
  const visible = groups
    .filter((g) => !g.onlyWhenSearching || q.length > 0)
    .map((g) => ({
      ...g,
      options: q
        ? g.options.filter((o) => normalize(o.label).includes(q))
        : g.options,
    }))
    .filter((g) => g.options.length > 0);

  /** La lista aplanada es la que recorren las flechas. */
  const flat = visible.flatMap((g) => g.options);
  const active = flat[Math.min(activeIndex, flat.length - 1)];

  // Cerrar al tocar afuera: el panel flota y no hay otra forma de salir con el mouse.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const choose = (next: string) => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    if (next !== value) onChange(next);
  };

  return (
    <div ref={wrapper} className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={value} />}
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        // Con algo elegido, lo elegido es el marcador de posición mientras se
        // escribe: se sigue viendo qué está filtrando hasta que se reemplaza.
        placeholder={open ? (selected?.label ?? placeholder) : placeholder}
        value={open ? query : (selected?.label ?? "")}
        className={cn(
          "h-9 w-full rounded-md border border-input bg-card pl-3 pr-8 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        )}
        onFocus={() => {
          setOpen(true);
          setQuery("");
          setActiveIndex(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return setOpen(true);
            const delta = e.key === "ArrowDown" ? 1 : -1;
            setActiveIndex((i) => {
              const next = Math.min(Math.max(i + delta, 0), flat.length - 1);
              return Number.isFinite(next) && next >= 0 ? next : 0;
            });
          } else if (e.key === "Enter") {
            if (!open) return;
            e.preventDefault();
            if (active) choose(active.value);
          } else if (e.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
        }}
      />

      {value && !open ? (
        <button
          type="button"
          aria-label={`Quitar ${ariaLabel.toLowerCase()}`}
          className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => choose("")}
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      )}

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute z-50 mt-1 max-h-72 w-full min-w-52 overflow-y-auto rounded-md border border-border bg-card p-1 shadow-lg"
        >
          {emptyLabel && !q && (
            <Item
              selected={value === ""}
              active={false}
              onSelect={() => choose("")}
            >
              <span className="text-muted-foreground">{emptyLabel}</span>
            </Item>
          )}

          {visible.map((group) => (
            <div key={group.label ?? "sin-grupo"}>
              {group.label && (
                <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                  {group.label}
                </div>
              )}
              {group.options.map((option) => (
                <Item
                  key={option.value}
                  selected={option.value === value}
                  active={option.value === active?.value}
                  onSelect={() => choose(option.value)}
                >
                  {option.label}
                </Item>
              ))}
            </div>
          ))}

          {flat.length === 0 && (
            <p className="px-2 py-3 text-center text-sm text-muted-foreground">
              {q ? "Nobody by that name" : "No options"}
            </p>
          )}

          {/* Que el resto exista se dice acá, no se descubre probando. */}
          {!q && groups.some((g) => g.onlyWhenSearching && g.options.length > 0) && (
            <p className="border-t border-border px-2 py-2 text-xs text-muted-foreground">
              Type to search outside the squad
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Item({
  selected,
  active,
  onSelect,
  children,
}: {
  selected: boolean;
  active: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      // El clic va en pointerdown: el input pierde el foco antes del click y
      // con el panel ya cerrado el clic no llegaría nunca.
      onPointerDown={(e) => {
        e.preventDefault();
        onSelect();
      }}
      className={cn(
        "cursor-pointer truncate rounded px-2 py-1.5 text-sm",
        active && "bg-muted",
        selected && "font-medium text-primary"
      )}
    >
      {children}
    </div>
  );
}
