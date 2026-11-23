import type { Metadata } from "next";
import { CalendarArrowDown } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { getCalendarEvents } from "@/modules/calendar/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { listProjects } from "@/modules/projects/queries";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { hitLimit } from "@/lib/limits";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { TruncationNotice } from "@/components/shared/truncation-notice";
import { Button } from "@/components/ui/button";
import {
  CalendarView,
  type CalendarEvent,
} from "@/components/calendar/calendar-view";
import { toDateInputValue } from "@/lib/dates";

export const metadata: Metadata = { title: "Calendar" };

type SP = Record<string, string | undefined>;

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  await requireUser();
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);

  const [{ tasks, milestones }, roadmaps, projects] = await Promise.all([
    getCalendarEvents({ roadmapId, projectId: sp.projectId, squadIds: active.scopeIds }),
    listRoadmaps(active.scopeIds),
    listProjects({ squadIds: active.scopeIds, roadmapId }),
  ]);

  const events: CalendarEvent[] = [
    ...tasks.map((t) => ({
      id: `t-${t.id}`,
      kind: "task" as const,
      title: t.title,
      day: toDateInputValue(t.dueDate),
      projectId: t.projectId,
      projectName: t.project.name,
      status: t.status,
    })),
    ...milestones.map((m) => ({
      id: `m-${m.id}`,
      kind: "milestone" as const,
      title: m.name,
      day: toDateInputValue(m.targetDate),
      projectId: m.projectId,
      projectName: m.project.name,
      status: m.status,
    })),
  ].filter((e) => e.day);

  const todayYMD = toDateInputValue(new Date());
  // El alcance no viaja: lo resuelve la ruta del .ics desde la sesión.
  const icsQuery = new URLSearchParams(
    Object.fromEntries(
      Object.entries({
        roadmapId: sp.roadmapId,
        projectId: sp.projectId,
      }).filter(([, v]) => v)
    ) as Record<string, string>
  ).toString();

  return (
    <div>
      <PageHeader
        title="Calendar"
        description="Tasks and milestones by their dates."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        <Button asChild variant="outline">
          <a href={`/api/export/calendar${icsQuery ? `?${icsQuery}` : ""}`}>
            <CalendarArrowDown />
            Download .ics
          </a>
        </Button>
      </PageHeader>

      <FilterBar
        path="/calendar"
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
            options: projects.map((p) => ({ value: p.id, label: p.name })),
          },
        ]}
      />

      {(hitLimit(tasks) || hitLimit(milestones)) && (
        <TruncationNotice what="eventos" />
      )}

      <CalendarView events={events} todayYMD={todayYMD} />
    </div>
  );
}
