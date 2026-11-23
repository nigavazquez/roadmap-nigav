"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { GLOBAL_ROLE_LABELS, toOptions } from "@/config/enums";
import type { AssignableSquad } from "@/modules/users/queries";
import {
  setUserNameAction,
  setUserRoleAction,
  setUserSquadAction,
} from "@/modules/users/actions";

const ROLE_OPTIONS = toOptions(GLOBAL_ROLE_LABELS);

/**
 * Nombre de la persona, editable en el lugar.
 *
 * Se guarda con Enter o al salir del campo, y Escape vuelve atrás sin guardar.
 * Existe para corregir una carga mal hecha sin recrear a nadie: recrear no se
 * puede, porque el correo queda reservado.
 */
export function UserNameEdit({
  id,
  name,
}: {
  id: string;
  name: string | null;
}) {
  const [value, setValue] = useState(name ?? "");
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save(next: string) {
    setEditing(false);
    if (next.trim() === (name ?? "")) {
      setValue(name ?? "");
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await setUserNameAction(id, next);
      if (!r.ok) {
        setValue(name ?? "");
        setError(r.message ?? "Error");
      }
    });
  }

  if (editing) {
    return (
      <Input
        aria-label="Name"
        autoFocus
        maxLength={120}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => save(value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save(value);
          } else if (e.key === "Escape") {
            setValue(name ?? "");
            setEditing(false);
          }
        }}
        className="h-7 w-48 text-sm"
      />
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      <span className="truncate">{value || "—"}</span>
      <button
        type="button"
        aria-label="Edit name"
        disabled={pending}
        onClick={() => setEditing(true)}
        className="text-muted-foreground hover:text-foreground disabled:opacity-50"
      >
        <Pencil className="size-3" />
      </button>
      {error && <span className="text-2xs text-[var(--sem-red)]">{error}</span>}
    </span>
  );
}

export function UserRoleSelect({
  id,
  role,
  disabled,
}: {
  id: string;
  role: string;
  disabled: boolean;
}) {
  const [value, setValue] = useState(role);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onChange(next: string) {
    const prev = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const r = await setUserRoleAction(id, next);
      if (!r.ok) {
        setValue(prev);
        setError(r.message ?? "Error");
      }
    });
  }

  return (
    <div>
      <Select
        value={value}
        disabled={disabled || pending}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-44 text-xs"
      >
        {ROLE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
      {error && <p className="mt-0.5 text-2xs text-[var(--sem-red)]">{error}</p>}
    </div>
  );
}

/**
 * Squad de la persona: con quién trabaja.
 *
 * "No squad" es una opción de verdad y no el hueco que queda cuando nadie
 * eligió: hay gente que todavía no está en ninguno, y forzar una elección
 * llenaría la columna de datos inventados.
 */
export function UserSquadSelect({
  id,
  squad,
  squads,
}: {
  id: string;
  /** El squad actual, que puede ser uno dado de baja. */
  squad: { id: string; name: string; isActive: boolean; deletedAt: Date | null } | null;
  squads: AssignableSquad[];
}) {
  const [value, setValue] = useState(squad?.id ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  /*
    Un squad dado de baja al que alguien todavía apunta no está en la lista de
    asignables, y sin esto el <select> mostraría el valor vacío: la fila diría
    "sin squad" cuando en realidad tiene uno que dejó de existir. Se agrega la
    opción, marcada, para que se vea que hay algo que corregir.
  */
  const stale =
    squad && !squads.some((s) => s.id === squad.id) ? squad : null;

  function onChange(next: string) {
    const prev = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const r = await setUserSquadAction(id, next || null);
      if (!r.ok) {
        setValue(prev);
        setError(r.message ?? "Error");
      }
    });
  }

  return (
    <div>
      <Select
        value={value}
        disabled={pending}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-44 text-xs"
      >
        <option value="">No squad</option>
        {stale && (
          <option value={stale.id}>{stale.name} · dado de baja</option>
        )}
        {squads.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      {error && <p className="mt-0.5 text-2xs text-[var(--sem-red)]">{error}</p>}
    </div>
  );
}
