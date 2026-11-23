"use client";

import { useMemo, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  deactivateUserAction,
  deleteUserAction,
  getOffboardingWorkAction,
  reactivateUserAction,
} from "@/modules/users/actions";
import type { OrphanItem, OrphanKind, OrphanWork } from "@/modules/users/queries";

/** Personas a las que se les puede pasar el trabajo. */
export interface OffboardingCandidate {
  id: string;
  name: string | null;
  email: string;
}

/**
 * Cómo se titula cada grupo del inventario. En singular y plural porque una
 * lista que dice "1 proyectos" se lee como un error de la aplicación, y acá lo
 * que se está mirando es justamente si la aplicación tiene razón.
 */
const GROUPS: { kind: OrphanKind; one: string; many: string }[] = [
  { kind: "project", one: "Project", many: "Projects" },
  { kind: "roadmap", one: "Roadmap", many: "Roadmaps" },
  { kind: "task", one: "Unfinished task", many: "Unfinished tasks" },
  { kind: "blocker", one: "open blocker", many: "open blockers" },
  { kind: "kpi", one: "KPI", many: "KPIs" },
];

const NADIE = "";

function keyOf(item: OrphanItem) {
  return `${item.kind}:${item.id}`;
}

function personName(p: OffboardingCandidate) {
  return p.name ?? p.email;
}

/**
 * El diálogo de baja: qué queda sin dueño y quién se hace cargo.
 *
 * No hay "asignar todo a" como valor inicial de los selectores. Existe como
 * botón aparte, y a propósito: repartir el trabajo de alguien que se fue es una
 * decisión por ítem, y un desplegable que ya viene con una respuesta puesta
 * consigue que nadie mire las demás.
 */
function OffboardingDialog({
  personLabel,
  work,
  candidates,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  personLabel: string;
  work: OrphanWork;
  candidates: OffboardingCandidate[];
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (reassign: Record<string, string | null>) => void;
}) {
  const [reassign, setReassign] = useState<Record<string, string>>(() =>
    Object.fromEntries(work.items.map((i) => [keyOf(i), NADIE]))
  );
  const [bulk, setBulk] = useState(NADIE);

  /*
    Cuánto se le está cargando a cada uno. Repartir mal no se puede impedir por
    software —pasarle todo al primero de la lista es un clic—, pero sí se puede
    hacer visible mientras se decide, que es cuando sirve.
  */
  const carga = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const to of Object.values(reassign)) {
      if (!to) continue;
      cuenta.set(to, (cuenta.get(to) ?? 0) + 1);
    }
    return [...cuenta.entries()]
      .map(([id, n]) => {
        const p = candidates.find((c) => c.id === id);
        return { label: p ? personName(p) : id, n };
      })
      .sort((a, b) => b.n - a.n);
  }, [reassign, candidates]);

  const sinResponsable = Object.values(reassign).filter((v) => !v).length;

  const auto: string[] = [];
  if (work.auto.credentials > 0) {
    auto.push(
      work.auto.credentials === 1
        ? "1 assistant access credential, which gets revoked"
        : `${work.auto.credentials} assistant access credentials, which get revoked`
    );
  }
  if (work.auto.capacities > 0) {
    auto.push(
      `Hours declared in ${work.auto.capacities} ${work.auto.capacities === 1 ? "sprint abierto" : "sprints abiertos"}, which are released`
    );
  }
  if (work.auto.memberships > 0) {
    auto.push(
      `${work.auto.memberships} ${work.auto.memberships === 1 ? "project membership" : "project memberships"}, which are removed`
    );
  }

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Dar de baja a {personLabel}</DialogTitle>
        <DialogDescription>
          This is left with no owner. Hand it to someone or leave it unowned, but decide now: afterwards nothing will remind you.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-5">
        {candidates.length > 1 && work.items.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
            <span className="text-xs text-muted-foreground">
              Hand everything to a single person:
            </span>
            <Select
              aria-label="Person taking over everything"
              value={bulk}
              onChange={(e) => setBulk(e.target.value)}
              className="h-8 w-52 text-xs"
            >
              <option value={NADIE}>Choose…</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {personName(c)}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!bulk}
              onClick={() =>
                setReassign(
                  Object.fromEntries(work.items.map((i) => [keyOf(i), bulk]))
                )
              }
            >
              Aplicar a los {work.items.length}
            </Button>
          </div>
        )}

        {GROUPS.map(({ kind, one, many }) => {
          const items = work.items.filter((i) => i.kind === kind);
          if (items.length === 0) return null;
          return (
            <section key={kind}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {items.length === 1 ? one : many} ({items.length})
              </h3>
              <ul className="space-y-1.5">
                {items.map((item) => {
                  const k = keyOf(item);
                  return (
                    <li
                      key={k}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">
                          {item.label}
                        </span>
                        {item.context && (
                          <span className="block truncate text-2xs text-muted-foreground">
                            {item.context}
                          </span>
                        )}
                      </span>
                      <Select
                        aria-label={`Who takes over ${item.label}`}
                        value={reassign[k] ?? NADIE}
                        onChange={(e) =>
                          setReassign((prev) => ({
                            ...prev,
                            [k]: e.target.value,
                          }))
                        }
                        className="h-8 w-52 shrink-0 text-xs"
                      >
                        <option value={NADIE}>No owner</option>
                        {candidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {personName(c)}
                          </option>
                        ))}
                      </Select>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {auto.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Resolves itself
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {auto.map((linea) => (
                <li key={linea}>{linea}</li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-xs text-muted-foreground">
          Their comments, their log and their trail in the history stay under their name. Reactivating them does not give back what is reassigned here.
        </p>
      </DialogBody>

      <DialogFooter className="flex-wrap justify-between gap-2">
        <p
          className={
            error
              ? "text-2xs text-[var(--sem-red)]"
              : "text-2xs text-muted-foreground"
          }
          aria-live="polite"
        >
          {error}
        </p>
        <p className="text-2xs text-muted-foreground" aria-live="polite">
          {carga.length > 0
            ? carga.map((c) => `${c.label}: ${c.n}`).join(" · ")
            : "Nobody is taking anything over yet"}
          {sinResponsable > 0 && ` · no owner: ${sinResponsable}`}
        </p>
        <span className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={pending}
            onClick={() =>
              onConfirm(
                Object.fromEntries(
                  Object.entries(reassign).map(([k, v]) => [k, v || null])
                )
              )
            }
          >
            {pending && <Loader2 className="size-3.5 animate-spin" />}
            Dar de baja
          </Button>
        </span>
      </DialogFooter>
    </DialogContent>
  );
}

/**
 * El interruptor de estado de una persona.
 *
 * Reactivar es un clic. Dar de baja no: antes de aplicarla se pide el inventario
 * del trabajo que quedaría sin dueño, y si hay algo se abre el diálogo. Sin
 * trabajo encima no hay nada que preguntar y la baja se aplica derecho, porque
 * una confirmación que no decide nada es sólo un clic más.
 */
export function UserActiveToggle({
  id,
  isActive,
  personLabel,
  candidates,
  disabled,
}: {
  id: string;
  isActive: boolean;
  personLabel: string;
  candidates: OffboardingCandidate[];
  disabled: boolean;
}) {
  const [active, setActive] = useState(isActive);
  const [work, setWork] = useState<OrphanWork | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  /* A quién se le puede pasar el trabajo: cualquiera menos quien se va. */
  const destinatarios = useMemo(
    () => candidates.filter((c) => c.id !== id),
    [candidates, id]
  );

  function aplicar(reassign: Record<string, string | null>, fingerprint: string) {
    startTransition(async () => {
      const r = await deactivateUserAction(id, { fingerprint, reassign });
      if (r.ok) {
        setActive(false);
        setWork(null);
        setError(null);
        toast(`${personLabel} was deactivated.`);
        return;
      }
      if (r.stale) {
        /*
          No alcanza con avisar: lo que hay para decidir es otro. Se reemplaza
          el inventario y el diálogo se rearma —la `key` es la huella—, así que
          las decisiones viejas no sobreviven a datos que ya no son.
        */
        setWork(r.work);
        setError(
          "This person's work changed while you were reviewing. Review it again."
        );
        return;
      }
      setError(r.message);
    });
  }

  function onClick() {
    setError(null);
    if (active) {
      startTransition(async () => {
        const r = await getOffboardingWorkAction(id);
        if (!r.ok) {
          setError(r.message);
          return;
        }
        if (r.work.items.length === 0) {
          aplicar({}, r.work.fingerprint);
          return;
        }
        setWork(r.work);
      });
      return;
    }
    startTransition(async () => {
      const r = await reactivateUserAction(id);
      if (r.ok) setActive(true);
      else setError(r.message ?? "Error");
    });
  }

  /*
    Borrar la saca del padrón y de los selectores, y no toca su rastro: lo que
    comentó, creó y cerró sigue siendo suyo, y su correo sigue reservado.

    Sólo se ofrece sobre alguien ya inactivo. Es el orden que tiene sentido: la
    baja es la que resuelve el trabajo asignado, y borrar sin pasar por ahí
    dejaría tareas a nombre de alguien que ya no está en ninguna lista.

    Y se confirma. Era un clic, y la persona desaparecía de la única pantalla
    desde donde se la podía ver; el caso que lo motivó terminó en un UPDATE a
    mano en producción.
  */
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function onDelete() {
    startTransition(async () => {
      const r = await deleteUserAction(id);
      if (!r.ok) {
        setError(r.message ?? "Error");
        return;
      }
      setConfirmingDelete(false);
      toast(`${personLabel} was deleted.`);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={active ? "outline" : "danger"}
        size="sm"
        disabled={disabled || pending}
        onClick={onClick}
      >
        {active ? "Active" : "Inactive"}
      </Button>
      {!active && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-1 text-[var(--sem-red)]"
          disabled={disabled || pending}
          onClick={() => {
            setError(null);
            setConfirmingDelete(true);
          }}
        >
          Delete
        </Button>
      )}

      <Dialog
        open={confirmingDelete}
        onOpenChange={(abierto) => {
          if (!abierto && !pending) setConfirmingDelete(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {personLabel}?</DialogTitle>
            <DialogDescription>
              They leave the user list and every picker.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2 text-sm">
            <p>
              Their history stays theirs: comments, activity and audit keep
              pointing to them.
            </p>
            <p>
              Their email stays reserved and cannot be used for someone else. To
              bring them back, invite the same email from <strong>Invite user</strong>{" "}
              and restore them.
            </p>
            {error && <p className="text-[var(--sem-red)]">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmingDelete(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={pending}
              onClick={onDelete}
            >
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Fuera del diálogo el error va acá, que es donde está el control. */}
      {error && work === null && !confirmingDelete && (
        <p className="mt-0.5 text-2xs text-[var(--sem-red)]">{error}</p>
      )}

      {/*
        Diálogo controlado: al cerrarse, Radix devuelve el foco al elemento que
        lo tenía antes de abrir, que es el botón de arriba.
      */}
      <Dialog
        open={work !== null}
        onOpenChange={(abierto) => {
          if (!abierto && !pending) setWork(null);
        }}
      >
        {work && (
          <OffboardingDialog
            key={work.fingerprint}
            personLabel={personLabel}
            work={work}
            candidates={destinatarios}
            pending={pending}
            error={error}
            onCancel={() => {
              setWork(null);
              setError(null);
            }}
            onConfirm={(reassign) => aplicar(reassign, work.fingerprint)}
          />
        )}
      </Dialog>
    </>
  );
}
