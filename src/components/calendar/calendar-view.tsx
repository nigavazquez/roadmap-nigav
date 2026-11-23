"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { enUS } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface CalendarEvent {
  id: string;
  kind: "task" | "milestone";
  title: string;
  day: string; // YYYY-MM-DD (día calendario AR)
  projectId: string;
  projectName: string;
  status: string;
}

type View = "month" | "week" | "day";

function parseYMD(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const WEEK_OPTS = { weekStartsOn: 1 } as const;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const OPEN = new Set(["NOT_STARTED", "PLANNED", "IN_PROGRESS", "IN_REVIEW", "BLOCKED"]);

function chipTone(ev: CalendarEvent, today: Date): string {
  if (ev.kind === "milestone") return "tone-critical";
  if (ev.status === "COMPLETED") return "tone-success";
  const diff = differenceInCalendarDays(parseYMD(ev.day), today);
  if (OPEN.has(ev.status) && diff < 0) return "tone-danger";
  if (OPEN.has(ev.status) && diff <= 5) return "tone-warning";
  return "tone-info";
}

function EventChip({ ev, today }: { ev: CalendarEvent; today: Date }) {
  return (
    <Link
      href={`/projects/${ev.projectId}`}
      title={`${ev.title} · ${ev.projectName}`}
      className={cn(
        "flex items-center gap-1 truncate rounded border px-1.5 py-0.5 text-xs",
        chipTone(ev, today)
      )}
    >
      {ev.kind === "milestone" && <Flag className="size-3 shrink-0" />}
      <span className="truncate">{ev.title}</span>
    </Link>
  );
}

export function CalendarView({
  events,
  todayYMD,
}: {
  events: CalendarEvent[];
  todayYMD: string;
}) {
  const today = parseYMD(todayYMD);
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState<Date>(today);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const arr = map.get(ev.day) ?? [];
      arr.push(ev);
      map.set(ev.day, arr);
    }
    return map;
  }, [events]);

  const eventsFor = (d: Date) =>
    eventsByDay.get(format(d, "yyyy-MM-dd")) ?? [];

  function go(dir: -1 | 0 | 1) {
    if (dir === 0) return setCursor(today);
    if (view === "month") setCursor((c) => addMonths(c, dir));
    else if (view === "week") setCursor((c) => addWeeks(c, dir));
    else setCursor((c) => addDays(c, dir));
  }

  const label =
    view === "month"
      ? format(cursor, "MMMM yyyy", { locale: enUS })
      : view === "week"
        ? `${format(startOfWeek(cursor, WEEK_OPTS), "d MMM", { locale: enUS })} – ${format(endOfWeek(cursor, WEEK_OPTS), "d MMM yyyy", { locale: enUS })}`
        : format(cursor, "EEEE d MMMM yyyy", { locale: enUS });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Previous" onClick={() => go(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="sm" onClick={() => go(0)}>
            Hoy
          </Button>
          <Button variant="outline" size="icon" aria-label="Next" onClick={() => go(1)}>
            <ChevronRight />
          </Button>
          <span className="ml-2 text-sm font-semibold capitalize">{label}</span>
        </div>
        <div className="flex overflow-hidden rounded-md border border-border">
          {(["month", "week", "day"] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                "px-3 py-1.5 text-sm transition-colors",
                view === v ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              {v === "month" ? "Month" : v === "week" ? "Week" : "Day"}
            </button>
          ))}
        </div>
      </div>

      {view === "month" && <MonthGrid cursor={cursor} today={today} eventsFor={eventsFor} />}
      {view === "week" && <WeekView cursor={cursor} today={today} eventsFor={eventsFor} />}
      {view === "day" && <DayView cursor={cursor} today={today} events={eventsFor(cursor)} />}
    </div>
  );
}

function MonthGrid({
  cursor,
  today,
  eventsFor,
}: {
  cursor: Date;
  today: Date;
  eventsFor: (d: Date) => CalendarEvent[];
}) {
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(cursor), WEEK_OPTS),
    end: endOfWeek(endOfMonth(cursor), WEEK_OPTS),
  });
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="grid grid-cols-7 border-b border-border bg-muted/50">
        {WEEKDAYS.map((w) => (
          <div key={w} className="px-2 py-1.5 text-center text-xs font-semibold uppercase text-muted-foreground">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const evs = eventsFor(d);
          const outside = !isSameMonth(d, cursor);
          const isToday = isSameDay(d, today);
          return (
            <div
              key={d.toISOString()}
              className={cn(
                "min-h-24 border-b border-r border-border p-1 last:border-r-0",
                outside && "bg-muted/30"
              )}
            >
              <div
                className={cn(
                  "mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs",
                  outside ? "text-muted-foreground" : "text-foreground",
                  isToday && "bg-primary font-semibold text-primary-foreground"
                )}
              >
                {format(d, "d")}
              </div>
              <div className="space-y-0.5">
                {evs.slice(0, 3).map((ev) => (
                  <EventChip key={ev.id} ev={ev} today={today} />
                ))}
                {evs.length > 3 && (
                  <p className="px-1 text-2xs text-muted-foreground">
                    +{evs.length - 3} more
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeekView({
  cursor,
  today,
  eventsFor,
}: {
  cursor: Date;
  today: Date;
  eventsFor: (d: Date) => CalendarEvent[];
}) {
  const days = eachDayOfInterval({
    start: startOfWeek(cursor, WEEK_OPTS),
    end: endOfWeek(cursor, WEEK_OPTS),
  });
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
      {days.map((d) => {
        const evs = eventsFor(d);
        const isToday = isSameDay(d, today);
        return (
          <div key={d.toISOString()} className="rounded-lg border border-border p-2">
            <div className={cn("mb-2 text-xs font-semibold capitalize", isToday && "text-primary")}>
              {format(d, "EEE d", { locale: enUS })}
            </div>
            <div className="space-y-1">
              {evs.length === 0 ? (
                <p className="text-2xs text-muted-foreground">—</p>
              ) : (
                evs.map((ev) => <EventChip key={ev.id} ev={ev} today={today} />)
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayView({
  cursor,
  today,
  events,
}: {
  cursor: Date;
  today: Date;
  events: CalendarEvent[];
}) {
  return (
    <div className="rounded-lg border border-border p-4">
      {events.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No events on {format(cursor, "d MMMM", { locale: enUS })}.
        </p>
      ) : (
        <ul className="space-y-2">
          {events.map((ev) => (
            <li key={ev.id} className="flex items-center gap-2">
              <EventChip ev={ev} today={today} />
              <span className="text-xs text-muted-foreground">{ev.projectName}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
