"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Select } from "@/components/ui/select";
import { setActiveSquad } from "@/lib/squad-actions";

export function SquadSwitcher({
  squads,
  activeSquadId,
  tribe,
}: {
  squads: { id: string; name: string }[];
  activeSquadId: string | null;
  /** La tribu de la persona. `null` = ve todas, o sea administración. */
  tribe: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <Select
      aria-label={tribe ? `Squads of ${tribe}` : "Alcance"}
      className="h-8 text-xs"
      defaultValue={activeSquadId ?? ""}
      disabled={pending}
      onChange={(e) => {
        const value = e.target.value || null;
        startTransition(async () => {
          await setActiveSquad(value);
          // Al cambiar de squad, se limpian los filtros de sección (query params).
          router.replace(pathname);
          router.refresh();
        });
      }}
    >
      {/*
        Con tribu, "todos" son los suyos y no los del área: elegir acota dentro
        de lo permitido y no hay opción que amplíe.
      */}
      <option value="">
        {tribe ? `Whole tribe ${tribe}` : "All tribes"}
      </option>
      {squads.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </Select>
  );
}
