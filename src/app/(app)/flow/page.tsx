import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUserSeesFlow } from "@/lib/flow-access-server";
import { addMonths, subMonths } from "date-fns";
import { requireUser } from "@/lib/rbac/session";
import { getAgenticData, getFlowData, getProjectMaps } from "@/modules/flow/queries";
import { buildMiniGraph, buildProjectMap } from "@/modules/flow/map";
import { buildBuckets, buildFlowLayout } from "@/modules/flow/layout";
import { buildAgenticLayout, DAY } from "@/modules/flow/agentic";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listSprints } from "@/modules/sprints/queries";
import { listProjects } from "@/modules/projects/queries";
import { listActiveUsers } from "@/modules/users/queries";
import { splitBySquad } from "@/lib/people";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { Button } from "@/components/ui/button";
import { TruncationNotice } from "@/components/shared/truncation-notice";
import { FlowGraph } from "@/components/flow/flow-graph";
import { AgenticGraph } from "@/components/flow/agentic-graph";
import { PortfolioMap, ProjectMapView } from "@/components/flow/project-map";
import { toDateInputValue } from "@/lib/dates";
import { filterHref } from "@/lib/filters";

export const metadata: Metadata = { title: "Flow" };

type SP = Record<string, string | undefined>;

/**
 * Tres lentes sobre el mismo trabajo. El mapa, la principal, muestra cada
 * proyecto como su grafo de tareas con el estado de los agentes encima: qué
 * está hecho, qué se construye, qué espera a una persona y qué está listo sin
 * que nadie lo tome. La de agentes mira el ciclo de los tickets por hora, y la
 * de proyectos, los proyectos por sprint.
 */
const LENSES = {
  map: {
    label: "Map",
    windows: {},
    default: "",
  },
  agents: {
    label: "Agents",
    windows: { "7d": "7 days", "14d": "14 days", "30d": "30 days" },
    default: "14d",
  },
  projects: {
    label: "Projects",
    windows: { "3m": "3 months", "6m": "6 months", "12m": "12 months" },
    default: "6m",
  },
} as const;
type LensKey = keyof typeof LENSES;

const MONTHS = { "3m": [3, 2], "6m": [6, 3], "12m": [12, 3] } as const;
const DAYS = { "7d": 7, "14d": 14, "30d": 30 } as const;
/** Buenos Aires no tiene horario de verano: el desfasaje es fijo. */
const AR_OFFSET_MINUTES = -180;

export default async function FlowPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireUser();
  // Fuera de Plataforma la ruta no existe: no se ofrece a medias ni se explica.
  if (!(await currentUserSeesFlow())) notFound();
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);
  const lens: LensKey = sp.lens === "projects" || sp.lens === "agents" ? sp.lens : "map";
  const windows = LENSES[lens].windows as Record<string, string>;
  // `window` sólo existe en las lentes con tiempo; el mapa es el estado de hoy.
  const windowKey = sp.window && sp.window in windows ? sp.window : LENSES[lens].default;

  const [roadmaps, projectList, users] = await Promise.all([
    listRoadmaps(active.scopeIds),
    listProjects({ squadIds: active.scopeIds, roadmapId }),
    listActiveUsers(),
  ]);
  const roadmapSquad = roadmaps.find((r) => r.id === roadmapId)?.squad ?? null;
  const people = splitBySquad(users, roadmapSquad?.id ?? active.squadId);
  const scope = {
    roadmapId,
    projectId: sp.projectId || undefined,
    ownerId: sp.ownerId || undefined,
    squadIds: active.scopeIds,
  };
  const now = new Date();

  let body: React.ReactNode;
  let truncated = false;
  let notice: string | null = null;

  if (lens === "map") {
    const data = await getProjectMaps({
      roadmapId,
      projectId: scope.projectId,
      squadIds: active.scopeIds,
      detail: !!scope.projectId,
    });
    truncated = data.truncated;
    const entries = data.projects.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      map: buildProjectMap({ tasks: p.tasks, phases: p.phases, relations: p.relations, now: now.getTime() }),
    }));
    // Un desarrollador elegido no recorta el mapa —sacar nodos rompería el
    // grafo—: lo que no es suyo se atenúa. En el portafolio deja los proyectos
    // donde tiene algo.
    body =
      scope.projectId && entries[0] ? (
        <ProjectMapView entry={entries[0]} ownerId={scope.ownerId} />
      ) : (
        <PortfolioMap
          entries={(scope.ownerId
            ? entries.filter((e) => e.map.nodes.some((n) => n.owner?.id === scope.ownerId))
            : entries
          ).map((e) => ({ ...e, mini: buildMiniGraph(e.map) }))}
          hrefs={Object.fromEntries(entries.map((e) => [e.id, filterHref("/flow", sp, { projectId: e.id })]))}
        />
      );
  } else if (lens === "agents") {
    const windowDays = DAYS[windowKey as keyof typeof DAYS];
    const since = new Date(now.getTime() - windowDays * DAY);
    const data = await getAgenticData({ ...scope, since });
    truncated = data.truncated;
    const layout = buildAgenticLayout({
      tickets: data.tickets,
      now: now.getTime(),
      windowDays,
      offsetMinutes: AR_OFFSET_MINUTES,
    });
    if (layout.untraceable > 0) {
      notice =
        layout.untraceable === 1
          ? "1 open ticket has no trace of when it started and is not drawn."
          : `${layout.untraceable} open tickets have no trace of when they started and are not drawn.`;
    }
    body = <AgenticGraph layout={layout} />;
  } else {
    const [back, ahead] = MONTHS[windowKey as keyof typeof MONTHS];
    const [data, sprints] = await Promise.all([
      getFlowData(scope),
      listSprints(),
    ]);
    truncated = data.truncated;
    const buckets = buildBuckets(
      sprints.map((s) => ({
        id: s.id,
        name: s.name,
        start: toDateInputValue(s.startDate),
        end: toDateInputValue(s.endDate),
      })),
      toDateInputValue(subMonths(now, back)),
      toDateInputValue(addMonths(now, ahead))
    );
    const layout = buildFlowLayout({
      projects: data.projects,
      edges: data.edges,
      buckets,
      today: toDateInputValue(now),
    });
    if (layout.undated.length > 0) {
      notice =
        layout.undated.length === 1
          ? `1 project has no dates and is not drawn: ${layout.undated[0]}.`
          : `${layout.undated.length} projects have no dates and are not drawn: ${layout.undated.join(", ")}.`;
    }
    body = <FlowGraph layout={layout} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Flow"
        description={
          lens === "map"
            ? "Each project as its graph of tasks, with the agents on top: what is done, what an agent is building, what waits on a person, and what is ready with nobody on it."
            : lens === "agents"
              ? "Every ticket is a branch off main: it opens when an agent starts it and merges when it closes. See how many agents run at once and where the work waits on a person."
              : "Every project is a branch that opens when it starts and merges when it closes. The width of the graph is how much runs in parallel."
        }
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      />

      <FilterBar
        path="/flow"
        params={sp}
        fields={[
          {
            kind: "select",
            name: "roadmapId",
            label: "Roadmap",
            all: "All roadmaps",
            value: roadmapId ?? "",
            clears: ["projectId"],
            className: "w-52",
            options: roadmaps.map((r) => ({ value: r.id, label: r.name })),
          },
          {
            kind: "select",
            name: "projectId",
            label: "Project",
            all: "All projects",
            className: "w-52",
            options: projectList.map((p) => ({ value: p.id, label: p.name })),
          },
          {
            kind: "person",
            name: "ownerId",
            label: "Developer",
            all: "Any developer",
            className: "w-48",
            membersLabel: people.squadLabel(roadmapSquad?.name ?? active.squad?.name),
            members: people.members,
            others: people.others,
          },
        ]}
      />

      <div className="mb-3 flex flex-wrap items-center gap-1 text-xs">
        {(Object.keys(LENSES) as LensKey[]).map((k) => (
          <Button key={k} asChild variant={lens === k ? "secondary" : "ghost"} size="sm">
            {/* Cambiar de lente vuelve a la ventana por defecto: las de una no existen en la otra. */}
            <Link href={filterHref("/flow", sp, { lens: k, window: undefined })}>{LENSES[k].label}</Link>
          </Button>
        ))}
        {Object.keys(windows).length > 0 && <span className="mx-2 h-4 w-px bg-border" />}
        {Object.entries(windows).map(([k, label]) => (
          <Button key={k} asChild variant={windowKey === k ? "secondary" : "ghost"} size="sm">
            <Link href={filterHref("/flow", sp, { window: k })}>{label}</Link>
          </Button>
        ))}
      </div>

      {notice && <p className="mb-3 rounded-md tone-warning px-3 py-2 text-sm">{notice}</p>}
      {truncated && <TruncationNotice what={lens === "agents" ? "tickets" : "projects"} />}

      {body}
    </div>
  );
}
