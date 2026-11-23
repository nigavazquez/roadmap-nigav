import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { listActivityPaged } from "@/modules/activity/queries";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { filterHref } from "@/lib/filters";
import { formatDateTime } from "@/lib/dates";
import { describeActivity } from "@/lib/activity-format";

export const metadata: Metadata = { title: "History" };

const ENTITY_FILTER = [
  { value: "Roadmap", label: "Roadmaps" },
  { value: "Project", label: "Projects" },
  { value: "Task", label: "Tasks" },
];

type SP = Record<string, string | undefined>;

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  await requireUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const data = await listActivityPaged({ entityType: sp.entityType, page });

  const withParams = (overrides: SP) => filterHref("/activity", sp, overrides);

  return (
    <div>
      <PageHeader
        title="Activity history"
        description="Audit trail: creation, changes and deletions. Read only."
      />

      <FilterBar
        path="/activity"
        params={sp}
        fields={[
          {
            kind: "select",
            name: "entityType",
            label: "Record type",
            all: "All activity",
            className: "w-52",
            options: ENTITY_FILTER,
          },
        ]}
      />

      {data.items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No records"
          description="No activity recorded yet."
        />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                <TH>Date and time</TH>
                <TH>User</TH>
                <TH>Action</TH>
              </TR>
            </THead>
            <TBody>
              {data.items.map((a) => (
                <TR key={a.id}>
                  <TD className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(a.createdAt)}
                  </TD>
                  <TD className="whitespace-nowrap">
                    {a.actor?.name ?? a.actor?.email ?? "Sistema"}
                  </TD>
                  <TD>{describeActivity(a)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>

          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {data.total} records · page {data.page} of {data.totalPages}
            </span>
            <div className="flex gap-2">
              {data.page <= 1 ? (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withParams({ page: String(data.page - 1) })}>
                    Previous
                  </Link>
                </Button>
              )}
              {data.page >= data.totalPages ? (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withParams({ page: String(data.page + 1) })}>
                    Next
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
