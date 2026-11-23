"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, UserPlus, X } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { initialActionState } from "@/lib/action-state";
import {
  GLOBAL_ROLE_LABELS,
  toOptions,
} from "@/config/enums";
import {
  inviteUserAction,
  restoreUserAction,
  type InviteUserState,
} from "@/modules/users/actions";
import type {
  AssignableSquad,
  InviteProjectOption,
} from "@/modules/users/queries";
import { useActionToast, useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/dates";

const ROLE_OPTIONS = toOptions(GLOBAL_ROLE_LABELS);

/*
  Sólo el proyecto. Tenía además un rol dentro de él, que era el único lugar de
  la aplicación desde donde se podía asignar y no había forma de corregirlo
  después. Sumar a alguien a un proyecto ahora es eso y nada más: lo que puede
  hacer lo dice su rol global.
*/
type Row = { projectId: string };

function projectLabel(p: InviteProjectOption): string {
  return `${p.name} · ${p.roadmap.quarter} ${p.roadmap.year}`;
}

export function InviteUserButton({
  projects,
  squads,
}: {
  projects: InviteProjectOption[];
  squads: AssignableSquad[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus />
        Invite user
      </Button>
      {open && (
        <InviteDialog
          projects={projects}
          squads={squads}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}

function InviteDialog({
  projects,
  squads,
  onOpenChange,
}: {
  projects: InviteProjectOption[];
  squads: AssignableSquad[];
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<InviteUserState, FormData>(
    inviteUserAction,
    initialActionState
  );
  useActionToast(state);
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [restoring, startRestore] = useTransition();
  const [restoreError, setRestoreError] = useState<string | null>(null);

  /*
    Lo que el alta dijo sobre la persona eliminada vale para el correo que se
    mandó. Si después se cambia el correo, el panel ya no habla de él: se
    esconde hasta el próximo intento.
  */
  const [emailEdited, setEmailEdited] = useState(false);
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    setEmailEdited(false);
    setRestoreError(null);
  }
  const restorable = emailEdited ? undefined : state.restorable;
  const busy = pending || restoring;

  useEffect(() => {
    if (state.ok) {
      router.refresh();
      onOpenChange(false);
    }
  }, [state.ok, onOpenChange, router]);

  const selectedIds = new Set(rows.map((r) => r.projectId).filter(Boolean));

  function addRow() {
    setRows((rs) => [...rs, { projectId: "" }]);
  }
  function updateRow(index: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }
  function removeRow(index: number) {
    setRows((rs) => rs.filter((_, i) => i !== index));
  }

  /*
    Restaura con el mismo formulario: lo que ya se escribió para el alta es lo
    que la persona va a tener. Se lee del formulario en el momento, no de lo que
    se mandó antes, por si se corrigió algo después del aviso.
  */
  function onRestore() {
    if (!formRef.current) return;
    const data = new FormData(formRef.current);
    startRestore(async () => {
      const r = await restoreUserAction(data);
      if (!r.ok) {
        setRestoreError(r.message ?? "Error");
        return;
      }
      toast(r.message ?? "User restored.");
      router.refresh();
      onOpenChange(false);
    });
  }

  const projectsJson = JSON.stringify(
    rows
      .filter((r) => r.projectId)
      .map((r) => r.projectId)
  );

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite user</DialogTitle>
        </DialogHeader>
        <form ref={formRef} action={formAction} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-4">
            {restorable ? (
              <RestorePanel
                deletedName={restorable.name}
                deletedAt={restorable.deletedAt}
                nextName={name.trim()}
                error={restoreError}
                pending={busy}
                onRestore={onRestore}
              />
            ) : (
              state.message &&
              !state.ok &&
              !emailEdited && (
                <p className="rounded-md border tone-danger px-3 py-2 text-sm">
                  {state.message}
                </p>
              )
            )}

            <Field
              label="Email"
              htmlFor="email"
              required
              hint="Must be an @example.com account."
            >
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="name@example.com"
                autoFocus
                onChange={() => setEmailEdited(true)}
              />
            </Field>

            <Field
              label="Name"
              htmlFor="name"
              hint="Optional. Filled in automatically on first Google sign-in."
            >
              <Input
                id="name"
                name="name"
                placeholder="e.g. Ana Perez"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>

            <Field label="Global role" htmlFor="role">
              <Select id="role" name="role" defaultValue="DEVELOPER">
                {ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Squad" htmlFor="squadId">
              <Select id="squadId" name="squadId" defaultValue="">
                <option value="">No squad — can be assigned later</option>
                {squads.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                It is the only membership declared. Everything comes from here: who they work with —the owner pickers and the capacity split— and what they see, because their tribe derives from the squad. Without a squad they see no work.
              </p>
            </Field>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Projects</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addRow}
                  disabled={projects.length === 0}
                >
                  <Plus />
                  Add
                </Button>
              </div>

              {projects.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No projects available yet.
                </p>
              ) : rows.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Optional: add them to one or more projects with a role.
                </p>
              ) : (
                <ul className="space-y-2">
                  {rows.map((row, i) => {
                    const available = projects.filter(
                      (p) => p.id === row.projectId || !selectedIds.has(p.id)
                    );
                    return (
                      <li key={i} className="flex items-end gap-2">
                        <div className="flex-1">
                          <Select
                            aria-label="Project"
                            value={row.projectId}
                            onChange={(e) =>
                              updateRow(i, { projectId: e.target.value })
                            }
                          >
                            <option value="">Pick a project…</option>
                            {available.map((p) => (
                              <option key={p.id} value={p.id}>
                                {projectLabel(p)}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove project"
                          onClick={() => removeRow(i)}
                        >
                          <X />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <input type="hidden" name="projects" value={projectsJson} />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || Boolean(restorable)}>
              {pending ? "Creating…" : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * El correo es de alguien eliminado: a quién, y la opción de restaurarla.
 *
 * El aviso de cambio de nombre es lo importante. Todo lo que esa fila hizo
 * antes pasa a mostrarse con el nombre nuevo, y sólo quien restaura sabe si eso
 * corrige un error de carga o mezcla a dos personas.
 */
function RestorePanel({
  deletedName,
  deletedAt,
  nextName,
  error,
  pending,
  onRestore,
}: {
  deletedName: string | null;
  deletedAt: string;
  nextName: string;
  error: string | null;
  pending: boolean;
  onRestore: () => void;
}) {
  const renames = Boolean(nextName) && nextName !== deletedName;
  return (
    <div className="space-y-2 rounded-md border tone-warning px-3 py-2 text-sm">
      <p>
        This email belongs to <strong>{deletedName ?? "a person"}</strong>, who
        was deleted on {formatDate(deletedAt)}. The email stays reserved, so they
        are restored instead of created again: they come back active, with the
        role, squad and projects in this form, and keep their history.
      </p>
      {renames && (
        <p>
          They will be restored as <strong>{nextName}</strong>. Everything this
          person did before will show under the new name — make sure it was
          theirs.
        </p>
      )}
      {error && <p className="text-[var(--sem-red)]">{error}</p>}
      <Button type="button" size="sm" onClick={onRestore} disabled={pending}>
        {pending ? "Restoring…" : `Restore ${renames ? nextName : (deletedName ?? "person")}`}
      </Button>
    </div>
  );
}
