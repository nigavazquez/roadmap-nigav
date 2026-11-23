import { guardExport } from "@/lib/export-guard";
import { getActiveSquad } from "@/lib/squad-context";
import { getCalendarEvents } from "@/modules/calendar/queries";
import { buildIcs, type IcsEvent } from "@/modules/exports/calendar-ics";
import { TASK_STATUS_LABELS, MILESTONE_STATUS_LABELS } from "@/config/enums";
import { toDateInputValue } from "@/lib/dates";

export async function GET(req: Request) {
  // Sesión y freno de volumen: una descarga barre tablas enteras.
  const guard = await guardExport();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const { tasks, milestones } = await getCalendarEvents({
    roadmapId: url.searchParams.get("roadmapId") ?? undefined,
    projectId: url.searchParams.get("projectId") ?? undefined,
    squadIds: (await getActiveSquad()).scopeIds,
  });

  const events: IcsEvent[] = [];
  for (const t of tasks) {
    const day = toDateInputValue(t.dueDate);
    if (!day) continue;
    events.push({
      // El dominio del UID queda como está a propósito: identifica el
      // evento en el calendario de quien ya está suscripto. Cambiarlo haría
      // que cada evento vuelva a aparecer como nuevo, duplicado.
      uid: `task-${t.id}@roadmap-it`,
      dateYMD: day,
      summary: `Task: ${t.title}`,
      description: `Project: ${t.project.name} · Status: ${
        TASK_STATUS_LABELS[t.status as keyof typeof TASK_STATUS_LABELS] ?? t.status
      }`,
    });
  }
  for (const m of milestones) {
    const day = toDateInputValue(m.targetDate);
    if (!day) continue;
    events.push({
      uid: `milestone-${m.id}@roadmap-it`,
      dateYMD: day,
      summary: `Milestone: ${m.name}`,
      description: `Project: ${m.project.name} · Status: ${
        MILESTONE_STATUS_LABELS[m.status as keyof typeof MILESTONE_STATUS_LABELS] ?? m.status
      }`,
    });
  }

  const ics = buildIcs(events, new Date());

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="roadmap-it.ics"`,
    },
  });
}
