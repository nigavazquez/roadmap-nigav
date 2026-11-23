import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  Ban,
  CalendarClock,
  CircleCheck,
  Clock,
  FileType,
  Flag,
  FolderKanban,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { getDashboardData } from "@/modules/dashboard/queries";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { Select } from "@/components/ui/select";
import {
  PRIORITY_LABELS,
  PRIORITY_TONE,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONE,
  RISK_LEVEL_LABELS,
  RISK_LEVEL_TONE,
  type PriorityName,
  type ProjectStatusName,
  type RiskLevelName,
} from "@/config/enums";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { BarList, type BarItem } from "@/components/shared/bar-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { EnumBadge } from "@/components/shared/enum-badge";
import { formatCurrency } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/dates";
import { describeActivity } from "@/lib/activity-format";
import { PriorityMark } from "@/components/shared/priority-mark";

export const metadata: Metadata = { title: "Dashboard" };

type SP = Record<string, string | undefined>;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireUser();
  const firstName = user.name?.split(" ")[0] ?? "equipo";
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);
  const [roadmaps, d] = await Promise.all([
    listRoadmaps(active.scopeIds),
    getDashboardData(roadmapId, active.scopeIds),
  ]);
  const selected = roadmaps.find((r) => r.id === roadmapId);

  const statusBars: BarItem[] = (
    Object.keys(PROJECT_STATUS_LABELS) as ProjectStatusName[]
  ).map((k) => ({
    label: PROJECT_STATUS_LABELS[k],
    value: d.statusCounts[k] ?? 0,
    tone: PROJECT_STATUS_TONE[k],
  }));

  const priorityBars: BarItem[] = (
    Object.keys(PRIORITY_LABELS) as PriorityName[]
  ).map((k) => ({
    label: PRIORITY_LABELS[k],
    value: d.priorityCounts[k] ?? 0,
    tone: PRIORITY_TONE[k],
  }));

  const budgetMax = Math.max(1, d.budgetPlanned, d.budgetActual);

  return (
    <div>
      <PageHeader
        title={`Hola, ${firstName}`}
        description={
          selected
            ? `Summary of roadmap “${selected.name}”.`
            : "Summary of every roadmap in the Technology area."
        }
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        <Button asChild variant="outline">
          <a href={active.squadId ? `/api/export/executive?squadId=${active.squadId}` : "/api/export/executive"}>
            <FileType />
            Informe ejecutivo
          </a>
        </Button>
      </PageHeader>

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <Select name="roadmapId" defaultValue={roadmapId ?? ""} className="w-72">
          <option value="">All roadmaps</option>
          {roadmaps.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Ver
        </Button>
        {sp.roadmapId && (
          <Button asChild variant="ghost">
            <Link href="/dashboard">Clear</Link>
          </Button>
        )}
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total projects" value={d.totalProjects} icon={FolderKanban} tone="info" />
        <StatCard label="In progress" value={d.statusCounts.IN_PROGRESS ?? 0} icon={Activity} tone="progress" />
        <StatCard label="Completed" value={d.statusCounts.COMPLETED ?? 0} icon={CircleCheck} tone="success" />
        <StatCard label="At risk" value={d.statusCounts.AT_RISK ?? 0} icon={TriangleAlert} tone="warning" />
        <StatCard label="Blocked" value={d.statusCounts.BLOCKED ?? 0} icon={Ban} tone="danger" />
        <StatCard label="Overdue tasks" value={d.tasksOverdue} icon={CalendarClock} tone="danger" />
        <StatCard label="Due soon" value={d.tasksDueSoon} icon={Clock} tone="warning" />
        <StatCard label="Budget spent" value={formatCurrency(d.budgetActual)} icon={Wallet} tone="neutral" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>By status</CardTitle>
              </CardHeader>
              <CardContent>
                <BarList items={statusBars} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>By priority</CardTitle>
              </CardHeader>
              <CardContent>
                <BarList items={priorityBars} />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Top risks</CardTitle>
              </CardHeader>
              <CardContent>
                {d.topRisks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No high or critical risks.</p>
                ) : (
                  <ul className="space-y-2">
                    {d.topRisks.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                        <Link href={`/projects/${r.project.id}`} className="min-w-0 truncate hover:text-primary hover:underline">
                          {r.title}
                        </Link>
                        <EnumBadge value={r.level as RiskLevelName} labels={RISK_LEVEL_LABELS} tones={RISK_LEVEL_TONE} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Upcoming milestones</CardTitle>
              </CardHeader>
              <CardContent>
                {d.upcomingMilestones.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No upcoming milestones.</p>
                ) : (
                  <ul className="space-y-2">
                    {d.upcomingMilestones.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                        <Link href={`/projects/${m.project.id}`} className="inline-flex min-w-0 items-center gap-1.5 hover:text-primary hover:underline">
                          <Flag className="size-3.5 shrink-0 text-[var(--tone-critical-fg)]" />
                          <span className="truncate">{m.name}</span>
                        </Link>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatDate(m.targetDate)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
              {d.recentActivity.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activity yet.</p>
              ) : (
                <ul className="space-y-3">
                  {d.recentActivity.map((a) => (
                    <li key={a.id} className="flex items-start gap-3 text-sm">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                      <div className="min-w-0">
                        <p>{describeActivity(a)}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(a.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4">
                <Link href="/activity" className="text-sm text-primary hover:underline">
                  See full history →
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Overall progress</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-2 text-3xl font-semibold tabular-nums">
                {d.overallProgress}%
              </p>
              <Progress value={d.overallProgress} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Budget</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-muted-foreground">Planned</span>
                  <span className="font-medium">{formatCurrency(d.budgetPlanned)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(d.budgetPlanned / budgetMax) * 100}%` }} />
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-muted-foreground">Actual</span>
                  <span className="font-medium">{formatCurrency(d.budgetActual)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-green-500" style={{ width: `${(d.budgetActual / budgetMax) * 100}%` }} />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Due soon</CardTitle>
            </CardHeader>
            <CardContent>
              {d.dueSoonTasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing due in the next 5 days.</p>
              ) : (
                <ul className="space-y-2">
                  {d.dueSoonTasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={`/projects/${t.projectId}`} className="min-w-0 truncate hover:text-primary hover:underline">
                        {t.title}
                      </Link>
                      <span className="shrink-0 text-xs text-[var(--sem-yellow)]">
                        {formatDate(t.dueDate)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {d.blockedProjects.length > 0 && (
            <Card className="border-[var(--tone-danger-bd)]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[var(--sem-red)]">
                  <Ban className="size-4" /> Blocked projects
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {d.blockedProjects.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={`/projects/${p.id}`} className="min-w-0 truncate font-medium hover:text-primary hover:underline">
                        {p.name}
                      </Link>
                      <PriorityMark value={p.priority as PriorityName} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
