import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { listNotifications } from "@/modules/notifications/queries";
import { markAllReadAction } from "@/modules/notifications/actions";
import { notificationHref } from "@/modules/notifications/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Notifications" };

type SP = Record<string, string | undefined>;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listNotifications({ userId: user.id, page });

  const withPage = (p: number) => `/notifications?page=${p}`;

  return (
    <div>
      <PageHeader title="Notifications" description="Your notices and mentions.">
        <form action={markAllReadAction}>
          <Button type="submit" variant="secondary">
            <Check />
            Mark all as read
          </Button>
        </form>
      </PageHeader>

      {data.items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" description="When there is news, it will show up here." />
      ) : (
        <>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {data.items.map((n) => {
              const href = notificationHref(n.entityType, n.entityId);
              const inner = (
                <div className={`flex items-start gap-3 px-4 py-3 ${!n.isRead ? "bg-primary/5" : ""}`}>
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.isRead ? "bg-transparent" : "bg-primary"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{n.title}</p>
                    {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                  </div>
                </div>
              );
              return (
                <li key={n.id}>
                  {href ? (
                    <Link href={href} className="block hover:bg-muted/40">
                      {inner}
                    </Link>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {data.total} notifications · page {data.page} of {data.totalPages}
            </span>
            <div className="flex gap-2">
              {data.page <= 1 ? (
                <Button variant="outline" size="sm" disabled>Previous</Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withPage(data.page - 1)}>Previous</Link>
                </Button>
              )}
              {data.page >= data.totalPages ? (
                <Button variant="outline" size="sm" disabled>Next</Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withPage(data.page + 1)}>Next</Link>
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
