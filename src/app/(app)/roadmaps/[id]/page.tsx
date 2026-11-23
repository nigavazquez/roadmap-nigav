import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FolderKanban } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { can, leads } from "@/lib/rbac/permissions";
import { getActiveSquad } from "@/lib/squad-context";
import { getRoadmap } from "@/modules/roadmaps/queries";
import { listSquadOptions } from "@/modules/squads/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listActiveUsers } from "@/modules/users/queries";
import { listCategories } from "@/modules/categories/queries";
import { templateOptionsByRoadmap } from "@/modules/process-templates/queries";
import type { ProjectFormOptions } from "@/modules/projects/form-values";
import { toRoadmapFormValues } from "@/modules/roadmaps/form-values";
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONE,
  ROADMAP_STATUS_LABELS,
  ROADMAP_STATUS_TONE,
  type PriorityName,
  type ProjectStatusName,
  type RoadmapStatusName,
} from "@/config/enums";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EnumBadge } from "@/components/shared/enum-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { RoadmapActionsMenu } from "@/components/roadmaps/roadmap-actions-menu";
import { CreateProjectButton } from "@/components/projects/create-project-button";
import { formatDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/utils";
import { PriorityMark } from "@/components/shared/priority-mark";

export const metadata: Metadata = { title: "Roadmap" };

export default async function RoadmapDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const active = await getActiveSquad();
  const [roadmap, squadOptions] = await Promise.all([
    // Entrar por el id respeta el mismo límite que el listado: fuera de la
    // tribu, el roadmap no existe.
    getRoadmap(id, active.allowedIds),
    listSquadOptions(),
  ]);
  if (!roadmap) notFound();

  // Conducir roadmaps es del rol; el alcance ya acotó cuáles se ven.
  const canManage = leads(user.role);
  /*
    Crear un proyecto se pregunta por su propia acción y no por `leads`: es la
    misma que evalúa el servidor, y no tiene por qué coincidir con quién
    administra el roadmap.

    Las opciones del formulario se arman igual que en el listado de proyectos,
    con una diferencia: acá el roadmap ya está elegido, así que el alta nace
    dentro del que se está mirando en vez de obligar a buscarlo en una lista de
    veintipico.
  */
  const canCreateProject = can("project:create", { globalRole: user.role });
  let projectOptions: ProjectFormOptions | null = null;
  if (canCreateProject) {
    const [roadmaps, users, categories] = await Promise.all([
      listRoadmaps(active.scopeIds),
      listActiveUsers(),
      listCategories(),
    ]);
    projectOptions = {
      roadmaps: roadmaps.map((r) => ({
        value: r.id,
        label: `${r.name} (${r.quarter} ${r.year})`,
      })),
      users: users.map((u) => ({ value: u.id, label: u.name ?? u.email })),
      categories: categories.map((c) => ({ value: c.id, label: c.name })),
      templates: await templateOptionsByRoadmap(roadmaps.map((r) => r.id)),
    };
  }

  return (
    <div>
      <Link
        href="/roadmaps"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Roadmaps
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral">
              {roadmap.quarter} {roadmap.year}
            </Badge>
            <EnumBadge
              value={roadmap.status as RoadmapStatusName}
              labels={ROADMAP_STATUS_LABELS}
              tones={ROADMAP_STATUS_TONE}
            />
          </div>
          <h2 className="text-xl font-semibold tracking-tight">{roadmap.name}</h2>
          <p className="text-sm text-muted-foreground">
            {roadmap.squad?.name}
            {roadmap.squad && roadmap.squad.tribes.length > 0
              ? ` · ${roadmap.squad.tribes.join(", ")}`
              : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {projectOptions && (
            <CreateProjectButton
              options={projectOptions}
              defaultRoadmapId={roadmap.id}
            />
          )}
          {canManage && (
            <RoadmapActionsMenu
            id={roadmap.id}
            name={roadmap.name}
            values={toRoadmapFormValues(roadmap)}
              squadOptions={squadOptions}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {roadmap.objective && (
            <Card>
              <CardHeader>
                <CardTitle>Overall objective</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {roadmap.objective}
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Projects ({roadmap.projects.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {roadmap.projects.length === 0 ? (
                <EmptyState
                  icon={FolderKanban}
                  title="No projects"
                  description="This roadmap has no projects yet."
                  className="border-0 bg-transparent py-8"
                />
              ) : (
                <ul className="divide-y divide-border">
                  {roadmap.projects.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/projects/${p.id}`}
                          className="block truncate text-sm font-medium hover:text-primary hover:underline"
                        >
                          {p.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {p._count.tasks}{" "}
                          {p._count.tasks === 1 ? "task" : "tasks"}
                        </p>
                      </div>
                      <PriorityMark value={p.priority as PriorityName} />
                      <EnumBadge
                        value={p.status as ProjectStatusName}
                        labels={PROJECT_STATUS_LABELS}
                        tones={PROJECT_STATUS_TONE}
                      />
                      <div className="hidden w-28 sm:block">
                        <Progress value={p.progress} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {roadmap.notes && (
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {roadmap.notes}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-muted-foreground">Progress</span>
                  <span className="font-medium tabular-nums">
                    {roadmap.progress}%
                  </span>
                </div>
                <Progress value={roadmap.progress} />
              </div>
              <Row label="Start" value={formatDate(roadmap.startDate)} />
              <Row label="End" value={formatDate(roadmap.endDate)} />
              <Row
                label="Budget planned"
                value={formatCurrency(
                  roadmap.budgetPlanned != null
                    ? Number(roadmap.budgetPlanned)
                    : null
                )}
              />
              <Row
                label="Budget spent"
                value={formatCurrency(
                  roadmap.budgetActual != null
                    ? Number(roadmap.budgetActual)
                    : null
                )}
              />
              <Row
                label="Owner"
                value={roadmap.owner?.name ?? roadmap.owner?.email ?? "—"}
              />
              <Row label="Last updated" value={formatDate(roadmap.updatedAt)} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
