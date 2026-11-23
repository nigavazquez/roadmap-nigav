import type { Metadata } from "next";
import Link from "next/link";
import { Zap } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { hasActiveFilters } from "@/lib/filters";
import { listAdHocRequests } from "@/modules/requests/queries";
import { toAdHocFormValues } from "@/modules/requests/form-values";
import { listProjects } from "@/modules/projects/queries";
import { listActiveUsers } from "@/modules/users/queries";
import {
  ADHOC_STATUS_LABELS,
  ADHOC_STATUS_TONE,
  PRIORITY_LABELS,
  toOptions,
  type AdHocStatusName,
  type PriorityName,
} from "@/config/enums";
import { getActiveSquad } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { EnumBadge } from "@/components/shared/enum-badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CreateRequestButton } from "@/components/requests/create-request-button";
import { RequestActionsMenu } from "@/components/requests/request-actions-menu";
import { formatDate } from "@/lib/dates";
import type { Option } from "@/modules/projects/form-values";
import { PriorityMark } from "@/components/shared/priority-mark";

export const metadata: Metadata = { title: "Urgent requests" };

const STATUS_OPTIONS = toOptions(ADHOC_STATUS_LABELS);
const PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

type SP = Record<string, string | undefined>;

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  await requireUser();
  const sp = await searchParams;
  const active = await getActiveSquad();

  const [requests, projects, users] = await Promise.all([
    listAdHocRequests({ projectId: sp.projectId, status: sp.status, priority: sp.priority, squadIds: active.scopeIds }),
    listProjects({ squadIds: active.scopeIds }),
    listActiveUsers(),
  ]);

  const userName = new Map(users.map((u) => [u.id, u.name ?? u.email]));
  const projectOptions: Option[] = projects.map((p) => ({ value: p.id, label: p.name }));
  const userOptions: Option[] = users.map((u) => ({ value: u.id, label: u.name ?? u.email }));
  const hasFilters = hasActiveFilters(sp, ["projectId", "priority", "status"]);

  return (
    <div>
      <PageHeader
        title="Urgent requests"
        description="Unplanned work you are asked for that can affect project progress. It is recorded so it can be explained in the summaries."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        <CreateRequestButton projects={projectOptions} users={userOptions} />
      </PageHeader>

      <FilterBar
        path="/requests"
        params={sp}
        fields={[
          {
            kind: "select",
            name: "projectId",
            label: "Project",
            all: "All projects",
            className: "w-48",
            options: projects.map((p) => ({ value: p.id, label: p.name })),
          },
          {
            kind: "select",
            name: "priority",
            label: "Urgency",
            all: "Urgency",
            className: "w-36",
            options: PRIORITY_OPTIONS,
          },
          {
            kind: "select",
            name: "status",
            label: "Status",
            all: "Status",
            className: "w-40",
            options: STATUS_OPTIONS,
          },
        ]}
      />

      {requests.length === 0 ? (
        <EmptyState
          icon={Zap}
          title={hasFilters ? "No results" : "No requests recorded"}
          description={
            hasFilters
              ? "Try adjusting the filters."
              : "Record here the urgent tasks you are asked for outside the roadmap."
          }
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Request</TH>
              <TH>Requested by</TH>
              <TH>Affected project</TH>
              <TH>Urgency</TH>
              <TH>Status</TH>
              <TH>Owner</TH>
              <TH>Requested</TH>
              <TH>Limit</TH>
              <TH></TH>
            </TR>
          </THead>
          <TBody>
            {requests.map((r) => (
              <TR key={r.id}>
                <TD className="max-w-72">
                  <span className="block truncate font-medium" title={r.title}>{r.title}</span>
                  {r.impact && (
                    <span className="line-clamp-1 text-xs text-muted-foreground" title={r.impact}>
                      Impacto: {r.impact}
                    </span>
                  )}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {r.requestedBy || "—"}
                </TD>
                <TD className="max-w-40">
                  {r.project ? (
                    <Link href={`/projects/${r.project.id}`} title={r.project.name} className="block max-w-[180px] truncate text-muted-foreground hover:text-primary hover:underline">
                      {r.project.name}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">General</span>
                  )}
                </TD>
                <TD>
                  <PriorityMark value={r.priority as PriorityName} />
                </TD>
                <TD>
                  <EnumBadge value={r.status as AdHocStatusName} labels={ADHOC_STATUS_LABELS} tones={ADHOC_STATUS_TONE} />
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {r.ownerId ? (userName.get(r.ownerId) ?? "—") : "—"}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDate(r.requestedAt)}
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDate(r.dueDate)}
                </TD>
                <TD>
                  <RequestActionsMenu
                    id={r.id}
                    values={toAdHocFormValues(r)}
                    projects={projectOptions}
                    users={userOptions}
                  />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}
