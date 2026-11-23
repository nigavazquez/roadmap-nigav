"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, Trash2, GitBranch, AlertTriangle, Archive, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Field } from "@/components/shared/field";
import { useToast } from "@/components/ui/toast";
import { DESTINATIONS } from "@/config/destinations";
import {
  validateTemplate,
  type TemplateIssue,
  type TemplateNodeInput,
} from "@/modules/process-templates/validation";
import {
  getTemplateTreeAction,
  deleteTemplateAction,
  retireTemplateAction,
  restoreTemplateAction,
  saveTemplateAction,
} from "@/modules/process-templates/actions";
import type {
  TemplateSummary,
  TemplateTree,
} from "@/modules/process-templates/queries";

/**
 * El catálogo de procesos de una tribu.
 *
 * Es la pantalla donde el proceso deja de vivir en una planilla. Dos cosas la
 * gobiernan:
 *
 * - **Se valida mientras se escribe.** Los problemas se marcan en la fila que
 *   los provoca, no en un cartel arriba de todo: en una plantilla de 47 etapas,
 *   "hay un error" no le sirve a nadie.
 * - **Guardar publica una versión.** Lo que ya se instanció no se mueve, y el
 *   contador de proyectos de cada plantilla está a la vista justamente para que
 *   se entienda a cuántos afecta el cambio que viene.
 */

const KINDS = [
  { value: "PHASE", label: "Phase" },
  { value: "TASK", label: "Task" },
  { value: "SUBTASK", label: "Subtask" },
] as const;

type Draft = {
  templateId?: string;
  tribe: string;
  name: string;
  description: string;
  nodes: TemplateNodeInput[];
};

function nuevaClave(): string {
  return `n${Math.random().toString(36).slice(2, 9)}`;
}

function draftDesde(tree: TemplateTree | null, tribe: string): Draft {
  if (!tree) {
    return { tribe, name: "", description: "", nodes: [] };
  }
  return {
    templateId: tree.id,
    tribe: tree.tribe,
    name: tree.name,
    description: tree.description ?? "",
    nodes: tree.nodes,
  };
}

export function ProcessTemplatesSettings({
  templates,
  writableTribes,
  canManage,
}: {
  templates: TemplateSummary[];
  writableTribes: string[];
  canManage: boolean;
}) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();

  const porTribu = useMemo(() => {
    const m = new Map<string, TemplateSummary[]>();
    for (const t of templates) m.set(t.tribe, [...(m.get(t.tribe) ?? []), t]);
    return [...m.entries()];
  }, [templates]);

  const abrirNueva = () => {
    setEditing(draftDesde(null, writableTribes[0] ?? ""));
  };

  const [error, setError] = useState<string | null>(null);

  const abrirExistente = (templateId: string) => {
    start(async () => {
      const r = await getTemplateTreeAction(templateId);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setError(null);
      setEditing(draftDesde(r.tree, r.tree.tribe));
    });
  };

  const accionSimple = (
    fn: typeof retireTemplateAction,
    templateId: string
  ) => {
    start(async () => {
      const r = await fn(templateId, { ok: false }, new FormData());
      if (r.ok) {
        setError(null);
        toast(r.message ?? "");
      } else {
        setError(r.message ?? "Could not complete the action.");
      }
    });
  };

  if (templates.length === 0 && !canManage) {
    return (
      <p className="text-sm text-muted-foreground">
        Your tribe has no processes defined yet. Projects are created empty, as always.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-md border tone-danger px-3 py-2 text-sm">{error}</p>
      )}

      {porTribu.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No processes defined yet. While the catalogue is empty, projects are created empty and nothing changes for anyone.
        </p>
      )}

      {porTribu.map(([tribe, filas]) => (
        <div key={tribe} className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {tribe}
          </h4>
          <Table>
            <THead>
              <TR>
                <TH>Process</TH>
                <TH>Version</TH>
                <TH>Stages</TH>
                <TH>Projects</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {filas.map((t) => (
                <TR key={t.id}>
                  <TD>
                    <div className="flex items-center gap-2">
                      <span className={t.retired ? "text-muted-foreground line-through" : ""}>
                        {t.name}
                      </span>
                      {t.retired && <Badge tone="cancelled">Retired</Badge>}
                    </div>
                    {t.description && (
                      <p className="text-xs text-muted-foreground">{t.description}</p>
                    )}
                  </TD>
                  <TD>{t.version ? `v${t.version}` : "—"}</TD>
                  <TD>{t.stages}</TD>
                  <TD>
                    {/* Cuántos proyectos nacieron de ella: es lo que vuelve
                        visible a cuántos afecta publicar una versión nueva. */}
                    {t.projects}
                  </TD>
                  <TD className="text-right">
                    {canManage && (
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => abrirExistente(t.id)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            accionSimple(
                              t.retired ? restoreTemplateAction : retireTemplateAction,
                              t.id
                            )
                          }
                        >
                          {t.retired ? <Undo2 /> : <Archive />}
                          {t.retired ? "Reactivate" : "Retire"}
                        </Button>
                        {/*
                          Borrar sólo aparece cuando nada nació de este proceso.
                          No se muestra deshabilitado con un cartel: un botón que
                          nunca se puede apretar enseña a ignorar los botones. La
                          columna de proyectos, que está a la vista, es la que
                          explica por qué no está.
                        */}
                        {t.projects === 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-[var(--sem-red)]"
                            disabled={pending}
                            onClick={() => accionSimple(deleteTemplateAction, t.id)}
                          >
                            <Trash2 />
                            Delete
                          </Button>
                        )}
                      </div>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      ))}

      {canManage && writableTribes.length > 0 && (
        <Button type="button" variant="outline" onClick={abrirNueva}>
          <Plus />
          New process
        </Button>
      )}

      {editing && (
        <TemplateEditor
          draft={editing}
          writableTribes={writableTribes}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function TemplateEditor({
  draft: inicial,
  writableTribes,
  onClose,
}: {
  draft: Draft;
  writableTribes: string[];
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(inicial);
  const [pending, start] = useTransition();
  const [serverIssues, setServerIssues] = useState<TemplateIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  // Se valida mientras se escribe, con la misma función que corre en el
  // servidor: no hay forma de que la pantalla diga que está bien y el guardado
  // lo rechace.
  const issues = useMemo(
    () => [...validateTemplate(draft), ...serverIssues],
    [draft, serverIssues]
  );
  const porNodo = useMemo(() => {
    const m = new Map<string, TemplateIssue[]>();
    for (const i of issues) {
      if (!i.nodeKey) continue;
      m.set(i.nodeKey, [...(m.get(i.nodeKey) ?? []), i]);
    }
    return m;
  }, [issues]);
  const generales = issues.filter((i) => !i.nodeKey);

  const setNode = (key: string, patch: Partial<TemplateNodeInput>) =>
    setDraft((d) => ({
      ...d,
      nodes: d.nodes.map((n) => (n.key === key ? { ...n, ...patch } : n)),
    }));

  const addNode = (kind: TemplateNodeInput["kind"]) =>
    setDraft((d) => ({
      ...d,
      nodes: [
        ...d.nodes,
        {
          key: nuevaClave(),
          kind,
          parentKey:
            kind === "PHASE"
              ? null
              : ([...d.nodes].reverse().find((n) =>
                  kind === "TASK" ? n.kind === "PHASE" : n.kind === "TASK"
                )?.key ?? null),
          name: "",
        },
      ],
    }));

  const removeNode = (key: string) =>
    setDraft((d) => ({
      ...d,
      nodes: d.nodes
        .filter((n) => n.key !== key && n.parentKey !== key)
        .map((n) => ({
          ...n,
          dependsOn: (n.dependsOn ?? []).filter((k) => k !== key),
        })),
    }));

  const guardar = () =>
    start(async () => {
      const r = await saveTemplateAction({
        templateId: draft.templateId,
        tribe: draft.tribe,
        name: draft.name,
        description: draft.description || null,
        nodes: draft.nodes,
      });
      setServerIssues(r.issues ?? []);
      if (r.ok) {
        setError(null);
        toast(r.message ?? "");
        onClose();
      } else {
        setError(r.message ?? "Could not save.");
      }
    });

  const padres = (kind: TemplateNodeInput["kind"]) =>
    draft.nodes.filter((n) =>
      kind === "TASK" ? n.kind === "PHASE" : n.kind === "TASK"
    );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            {draft.templateId ? "Edit process" : "New process"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name" required>
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="NPI"
              />
            </Field>
            <Field
              label="Tribe"
              required
              hint={draft.templateId ? "It cannot be moved to another tribe." : undefined}
            >
              <Select
                value={draft.tribe}
                disabled={Boolean(draft.templateId)}
                onChange={(e) => setDraft({ ...draft, tribe: e.target.value })}
              >
                {writableTribes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Description">
              <Input
                value={draft.description}
                onChange={(e) =>
                  setDraft({ ...draft, description: e.target.value })
                }
              />
            </Field>
          </div>

          {(generales.length > 0 || error) && (
            <div className="rounded-md border tone-danger px-3 py-2 text-sm">
              {error && <p>{error}</p>}
              {generales.map((i, idx) => (
                <p key={idx}>{i.message}</p>
              ))}
            </div>
          )}

          <div className="space-y-2">
            {draft.nodes.map((node) => {
              const problemas = porNodo.get(node.key) ?? [];
              const sangria =
                node.kind === "PHASE" ? "" : node.kind === "TASK" ? "ml-4" : "ml-8";
              return (
                <div
                  key={node.key}
                  className={`${sangria} rounded-md border px-3 py-2 ${
                    problemas.length > 0 ? "tone-danger" : "border-border"
                  }`}
                >
                  <div className="flex flex-wrap items-end gap-2">
                    <Select
                      className="w-28"
                      value={node.kind}
                      onChange={(e) =>
                        setNode(node.key, {
                          kind: e.target.value as TemplateNodeInput["kind"],
                        })
                      }
                    >
                      {KINDS.map((k) => (
                        <option key={k.value} value={k.value}>
                          {k.label}
                        </option>
                      ))}
                    </Select>

                    <Input
                      className="min-w-48 flex-1"
                      value={node.name}
                      placeholder="Stage name"
                      onChange={(e) => setNode(node.key, { name: e.target.value })}
                    />

                    {node.kind !== "PHASE" && (
                      <Select
                        className="w-40"
                        value={node.parentKey ?? ""}
                        onChange={(e) =>
                          setNode(node.key, { parentKey: e.target.value || null })
                        }
                      >
                        <option value="">— no parent —</option>
                        {padres(node.kind).map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.name || "(unnamed)"}
                          </option>
                        ))}
                      </Select>
                    )}

                    {node.kind !== "PHASE" && (
                      <>
                        <Input
                          className="w-24"
                          value={node.owner ?? ""}
                          placeholder="Owner"
                          onChange={(e) =>
                            setNode(node.key, { owner: e.target.value || null })
                          }
                        />
                        <Input
                          className="w-20"
                          type="number"
                          min={0}
                          value={node.durationDays ?? ""}
                          placeholder="days"
                          onChange={(e) =>
                            setNode(node.key, {
                              durationDays: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant={node.perDestination ? "primary" : "ghost"}
                          title="Branches by destination"
                          onClick={() =>
                            setNode(node.key, {
                              perDestination: !node.perDestination,
                            })
                          }
                        >
                          <GitBranch />
                        </Button>
                      </>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => removeNode(node.key)}
                    >
                      <Trash2 />
                    </Button>
                  </div>

                  {node.kind !== "PHASE" && node.perDestination && (
                    <div className="mt-2 flex flex-wrap gap-3 border-t border-border pt-2">
                      {DESTINATIONS.map((d) => {
                        const decl = (node.destinations ?? []).find(
                          (x) => x.destination === d.code
                        );
                        const aplica = decl?.applies ?? true;
                        return (
                          <label
                            key={d.code}
                            className="flex items-center gap-1.5 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={aplica}
                              onChange={(e) =>
                                setNode(node.key, {
                                  destinations: [
                                    ...(node.destinations ?? []).filter(
                                      (x) => x.destination !== d.code
                                    ),
                                    {
                                      destination: d.code,
                                      applies: e.target.checked,
                                      durationDays: decl?.durationDays ?? null,
                                    },
                                  ],
                                })
                              }
                            />
                            {d.code}
                            <Input
                              className="w-16"
                              type="number"
                              min={0}
                              disabled={!aplica}
                              value={decl?.durationDays ?? ""}
                              placeholder="days"
                              onChange={(e) =>
                                setNode(node.key, {
                                  destinations: [
                                    ...(node.destinations ?? []).filter(
                                      (x) => x.destination !== d.code
                                    ),
                                    {
                                      destination: d.code,
                                      applies: aplica,
                                      durationDays: e.target.value
                                        ? Number(e.target.value)
                                        : null,
                                    },
                                  ],
                                })
                              }
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {node.kind !== "PHASE" && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground">After:</span>
                      {draft.nodes
                        .filter((n) => n.kind !== "PHASE" && n.key !== node.key)
                        .map((n) => {
                          const on = (node.dependsOn ?? []).includes(n.key);
                          return (
                            <button
                              key={n.key}
                              type="button"
                              className={`rounded border px-1.5 py-0.5 ${
                                on
                                  ? "border-transparent bg-[var(--accent)] text-[var(--accent-foreground)]"
                                  : "border-border text-muted-foreground"
                              }`}
                              onClick={() =>
                                setNode(node.key, {
                                  dependsOn: on
                                    ? (node.dependsOn ?? []).filter(
                                        (k) => k !== n.key
                                      )
                                    : [...(node.dependsOn ?? []), n.key],
                                })
                              }
                            >
                              {n.name || "(unnamed)"}
                            </button>
                          );
                        })}
                    </div>
                  )}

                  {problemas.map((p, idx) => (
                    <p
                      key={idx}
                      className="mt-1.5 flex items-start gap-1.5 text-xs text-[var(--sem-red)]"
                    >
                      <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                      {p.message}
                    </p>
                  ))}
                </div>
              );
            })}
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => addNode("PHASE")}>
              <Plus /> Phase
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => addNode("TASK")}>
              <Plus /> Etapa
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => addNode("SUBTASK")}
            >
              <Plus /> Subtarea
            </Button>
          </div>
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto text-xs text-muted-foreground">
            {issues.length > 0
              ? `${issues.length} ${issues.length === 1 ? "problema" : "problemas"} to resolve`
              : `${draft.nodes.filter((n) => n.kind !== "PHASE").length} stages · ready to publish`}
          </span>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={guardar}
            disabled={pending || issues.length > 0 || !draft.name.trim()}
          >
            {pending ? "Saving…" : "Publish version"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
