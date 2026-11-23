import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { can, leads } from "@/lib/rbac/permissions";
import { getActiveSquad } from "@/lib/squad-context";
import { getProject, listProjects } from "@/modules/projects/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listActiveUsers } from "@/modules/users/queries";
import { listCategories } from "@/modules/categories/queries";
import {
  toProjectFormValues,
  type ProjectFormOptions,
} from "@/modules/projects/form-values";
import {
  listProjectTaskTree,
  type TaskNode,
} from "@/modules/tasks/queries";
import { CollapsibleMarkdown } from "@/components/shared/collapsible-markdown";
import { listProjectPhases } from "@/modules/phases/queries";
import { ProjectTasks } from "@/components/tasks/project-tasks";
import { listSprints } from "@/modules/sprints/queries";
import { listComments } from "@/modules/comments/queries";
import { CommentsSection } from "@/components/comments/comments-section";
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONE,
  type PriorityName,
  type ProjectStatusName,
  type TaskStatusName,
} from "@/config/enums";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EnumBadge } from "@/components/shared/enum-badge";
import { ProjectActionsMenu } from "@/components/projects/project-actions-menu";
import type { TaskTreeNode } from "@/components/tasks/task-tree";
import { formatDate } from "@/lib/dates";
import { formatCurrency, formatHours } from "@/lib/utils";
import { templateOriginOfProject } from "@/modules/process-templates/queries";
import { destinationLabel } from "@/config/destinations";
import { PriorityMark } from "@/components/shared/priority-mark";
import { CollapsibleCard } from "@/components/ui/collapsible-card";
import { ProjectMapView } from "@/components/flow/project-map";
import { getProjectMaps } from "@/modules/flow/queries";
import { buildProjectMap } from "@/modules/flow/map";
import { currentUserSeesFlow } from "@/lib/flow-access-server";

export const metadata: Metadata = { title: "Project" };

function toTreeNodes(nodes: TaskNode[]): TaskTreeNode[] {
  return nodes.map((n) => {
    const owner = n.assignees.find((a) => a.isOwner);
    return {
      id: n.id,
      code: n.code,
      title: n.title,
      status: n.status as TaskStatusName,
      priority: n.priority as PriorityName,
      progress: n.progress,
      estimatedHours: n.estimatedHours == null ? null : Number(n.estimatedHours),
      startDate: n.startDate ? n.startDate.toISOString() : null,
      dueDate: n.dueDate ? n.dueDate.toISOString() : null,
      actualEnd: n.actualEnd ? n.actualEnd.toISOString() : null,
      completed: n.status === "COMPLETED",
      ownerName: owner ? (owner.user.name ?? owner.user.email) : null,
      assigneeIds: n.assignees.map((a) => a.userId),
      collaboratorNames: n.assignees
        .filter((a) => !a.isOwner)
        .map((a) => a.user.name ?? a.user.email),
      blockerReason: n.blockers[0]?.description ?? null,
      allSubtasksDone:
        n.subtasks.length > 0 &&
        n.subtasks.every((s) => s.status === "COMPLETED"),
      subtasks: toTreeNodes(n.subtasks),
    };
  });
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ task?: string }>;
}) {
  const { id } = await params;
  // Enlace profundo desde el Gantt: abre el detalle de esa tarea al entrar.
  const { task: openTaskId } = await searchParams;
  const user = await requireUser();
  const active = await getActiveSquad();
  // Entrar por el id respeta el mismo límite que el listado: fuera de la tribu,
  // el proyecto no existe.
  const project = await getProject(id, active.allowedIds);
  if (!project) notFound();

  /*
    Salía de la membresía: LEAD editaba todo, COLLABORATOR sólo sus tareas. Sale
    del rol, que es el único eje que quedó. Estar en el equipo del proyecto ya no
    otorga ni quita nada; sirve para asignar y para avisar.
  */
  const rol = { globalRole: user.role };
  const conduce = leads(user.role);
  const canEdit = can("project:update", rol);
  /*
    Gestionar es armar la estructura: fases, tareas y subtareas, crearlas,
    moverlas y borrarlas. Con esto un Developer edita también las tareas que no
    tiene asignadas, que es lo que la regla ya decía.
  */
  const canManageTasks =
    can("phase:manage", rol) && can("task:create", rol) && can("task:delete", rol);
  const canContribute = can("task:update", rol);

  const canComment = can("comment:create", { globalRole: user.role });

  const [
    roadmaps,
    users,
    categories,
    taskTree,
    phases,
    comments,
    sprints,
    hermanos,
    mapData,
  ] =
    await Promise.all([
      // Con alcance: el desplegable de "mover a otro roadmap" no puede ofrecer
      // —ni nombrar— roadmaps de otra tribu. Va con lo permitido y no con lo
      // elegido: mover a otro squad de la misma tribu es legítimo, y un filtro
      // puesto en otra pantalla no tiene por qué impedirlo.
      canEdit ? listRoadmaps(active.allowedIds) : Promise.resolve([]),
      listActiveUsers(),
      canEdit ? listCategories() : Promise.resolve([]),
      listProjectTaskTree(project.id),
      listProjectPhases(project.id),
      listComments({ projectId: project.id }),
      listSprints(),
      // Los proyectos del mismo roadmap: es a dónde se puede mudar una fase que
      // quedó en el proyecto equivocado. Sólo hace falta si se puede gestionar.
      canManageTasks
        ? listProjects({ roadmapId: project.roadmap.id })
        : Promise.resolve([]),
      // El mapa es de Flow, que por ahora es de Plataforma: al resto ni se le consulta.
      // El acceso al proyecto ya lo resolvió `getProject`: acá no se vuelve a acotar.
      currentUserSeesFlow().then((sees) =>
        sees ? getProjectMaps({ projectId: project.id, detail: true }) : { projects: [], truncated: false }
      ),
    ]);
  const mapSource = mapData.projects[0];
  const projectMap = mapSource
    ? buildProjectMap({
        tasks: mapSource.tasks,
        phases: mapSource.phases,
        relations: mapSource.relations,
        now: new Date().getTime(),
      })
    : null;
  const sprintOptions = sprints.map((s) => ({ value: s.id, label: s.name }));
  // Con un solo proyecto en el roadmap no hay a dónde mover: el selector no
  // aparece, en vez de ofrecer una lista de un elemento que no hace nada.
  const siblingProjects =
    hermanos.length > 1
      ? hermanos.map((p) => ({ id: p.id, name: p.name }))
      : [];

  const commentVM = comments.map((c) => ({
    id: c.id,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    author: { id: c.author.id, name: c.author.name, email: c.author.email },
    replies: c.replies.map((r) => ({
      id: r.id,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
      author: { id: r.author.id, name: r.author.name, email: r.author.email },
    })),
  }));

  const origen = await templateOriginOfProject(project.id);
  const options: ProjectFormOptions = {
    roadmaps: roadmaps.map((r) => ({
      value: r.id,
      label: `${r.name} (${r.quarter} ${r.year})`,
    })),
    users: users.map((u) => ({ value: u.id, label: u.name ?? u.email })),
    categories: categories.map((c) => ({ value: c.id, label: c.name })),
  };

  const phaseGroups = phases.map((ph) => ({
    id: ph.id,
    name: ph.name,
    description: ph.description,
    nodes: toTreeNodes(taskTree.filter((t) => t.phaseId === ph.id)),
    // Los agregados los mantiene el dominio en columnas `derived*`; acá sólo
    // se convierten los Decimal de Prisma a number para cruzar al cliente.
    estimatedHours:
      ph.derivedEstimatedHours == null ? null : Number(ph.derivedEstimatedHours),
    estimatedCount: ph.estimatedCount,
    totalTaskCount: ph.taskCount,
  }));
  const unphasedNodes = toTreeNodes(taskTree.filter((t) => !t.phaseId));
  const phaseOptions = phases.map((ph) => ({ value: ph.id, label: ph.name }));

  const businessFields = [
    { label: "Objective", value: project.objective },
    { label: "Problem it solves", value: project.problem },
    { label: "Why / what for", value: project.rationale },
    { label: "How it will be done", value: project.approach },
    { label: "Business impact", value: project.businessImpact },
  ].filter((f) => f.value);

  return (
    <div>
      <Link
        href={`/roadmaps/${project.roadmap.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {project.roadmap.name}
      </Link>

      <div className="mb-4">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <PriorityMark value={project.priority as PriorityName} />
          <EnumBadge value={project.status as ProjectStatusName} labels={PROJECT_STATUS_LABELS} tones={PROJECT_STATUS_TONE} />
          {project.category && <Badge tone="neutral">{project.category.name}</Badge>}
          {/*
            De qué proceso nació. Es la línea base del proceso, al lado de la de
            fechas: permite decir "este proyecto corrió la v3" sin arqueología,
            y avisa cuando el proceso siguió y este proyecto quedó con el de
            antes —que no es un error, es lo que el versionado existe para poder
            distinguir—.
          */}
          {origen && (
            <Badge tone={origen.outdated ? "warning" : "info"}>
              {origen.name} · v{origen.version}
              {origen.outdated && " (a later version exists)"}
              {origen.retired && " (proceso retirado)"}
            </Badge>
          )}
          {project.destinations.length > 0 && (
            <Badge tone="neutral">
              {project.destinations.map(destinationLabel).join(" · ")}
            </Badge>
          )}
        </div>
        {/* El menú va pegado al título, no al borde derecho de la pantalla. */}
        <div className="flex items-center gap-1">
          <h2 className="min-w-0 truncate text-xl font-semibold tracking-tight">
            {project.name}
          </h2>
          {canEdit && (
            <ProjectActionsMenu
              id={project.id}
              name={project.name}
              values={toProjectFormValues(project)}
              options={options}
              canDelete={can("project:delete", rol)}
            />
          )}
        </div>
      </div>

      {/*
        Resumen como banda del encabezado: en tarjeta lateral quedaba a la
        altura de las fases y había que scrollear para ver el estado del
        proyecto, que es lo primero que se busca.
      */}
      <div className="mb-4 rounded-lg border border-border px-4 py-3">
        <div className="mb-3">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium tabular-nums">{project.progress}%</span>
          </div>
          <Progress value={project.progress} />
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
          <Metric label="Tasks" value={String(project._count.tasks)} />
          <Metric
            label="Estimated hours"
            value={formatHours(
              project.derivedEstimatedHours == null
                ? null
                : Number(project.derivedEstimatedHours)
            )}
          />
          <Metric
            label="Owner"
            value={project.owner?.name ?? project.owner?.email ?? "—"}
          />
          <Metric
            label="Budget"
            value={
              project.budgetNotApplicable
                ? "Not applicable"
                : `${formatCurrency(
                    project.budgetActual != null ? Number(project.budgetActual) : null
                  )} / ${formatCurrency(
                    project.budgetPlanned != null ? Number(project.budgetPlanned) : null
                  )}`
            }
          />
          <Metric label="Planned start" value={formatDate(project.plannedStart)} />
          <Metric label="Planned end" value={formatDate(project.plannedEnd)} />
          <Metric label="Actual start" value={formatDate(project.actualStart)} />
          <Metric label="Actual end" value={formatDate(project.actualEnd)} />
        </dl>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <Badge tone="neutral">{project._count.risks} riesgos</Badge>
          <Badge tone="neutral">{project._count.blockers} bloqueos</Badge>
          <Badge tone="neutral">{project._count.milestones} hitos</Badge>
          <span className="ml-auto text-xs text-muted-foreground">
            Last updated {formatDate(project.updatedAt)}
          </span>
        </div>
      </div>

      <div className="space-y-4">
          {/*
            La descripción vive acá y no en el encabezado: desplegada empujaba
            el Resumen media pantalla para abajo, y el Resumen es lo que se mira
            primero al abrir un proyecto.
          */}
          {project.description && (
            <CollapsibleMarkdown
              text={project.description}
              className="text-sm text-muted-foreground"
            />
          )}
          {businessFields.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Business context</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {businessFields.map((f) => (
                  <div key={f.label}>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {f.label}
                    </p>
                    <p className="mt-0.5 whitespace-pre-line text-sm">{f.value}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {projectMap && projectMap.nodes.length > 0 && (
            <CollapsibleCard
              id="map"
              title="Map"
              description={`${projectMap.summary.progress}% done · ${projectMap.summary.agentsBuilding} ${projectMap.summary.agentsBuilding === 1 ? "agent" : "agents"} building · ${projectMap.summary.review} waiting review · ${projectMap.summary.ready} ready to pick up`}
            >
              <ProjectMapView
                embedded
                entry={{ id: project.id, name: project.name, status: project.status, map: projectMap }}
              />
            </CollapsibleCard>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Phases</CardTitle>
            </CardHeader>
            <CardContent>
              <ProjectTasks
                projectId={project.id}
                projectName={project.name}
                openTaskId={openTaskId}
                phases={phaseGroups}
                unphased={unphasedNodes}
                users={options.users}
                phaseOptions={phaseOptions}
                siblingProjects={siblingProjects}
                sprints={sprintOptions}
                canManage={canManageTasks}
                canContribute={Boolean(canContribute)}
                currentUserId={user.id}
              />
            </CardContent>
          </Card>

          {(project.kpiName || project.successCriteria || project.slaCommitment) && (
            <Card>
              <CardHeader>
                <CardTitle>Indicators and commitments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {project.kpiName && <Row label="KPI" value={project.kpiName} />}
                {project.kpiTarget && <Row label="KPI target" value={project.kpiTarget} />}
                {project.successCriteria && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Success criterion
                    </p>
                    <p className="mt-0.5 whitespace-pre-line">{project.successCriteria}</p>
                  </div>
                )}
                {project.slaCommitment && <Row label="SLA" value={project.slaCommitment} />}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Comments ({comments.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <CommentsSection
                target={{ projectId: project.id }}
                comments={commentVM}
                canComment={canComment}
                canModerate={conduce}
                currentUserId={user.id}
              />
            </CardContent>
          </Card>
      </div>
    </div>
  );
}

/** Fila etiqueta/valor, en las tarjetas de detalle. */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

/** Par etiqueta/valor de la banda de resumen. */
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-medium" title={value}>
        {value}
      </dd>
    </div>
  );
}

