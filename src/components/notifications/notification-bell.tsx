"use client";

import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { markAllReadAction } from "@/modules/notifications/actions";
import { notificationHref } from "@/modules/notifications/format";
import { formatDateTime } from "@/lib/dates";

export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string; // ISO
}

export function NotificationBell({
  unreadCount,
  items,
}: {
  unreadCount: number;
  items: NotificationItem[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-[var(--sem-red)] px-1 text-2xs font-semibold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <form action={markAllReadAction}>
              <button
                type="submit"
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <Check className="size-3" />
                Mark all read
              </button>
            </form>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No notifications.
            </p>
          ) : (
            <ul>
              {items.map((n) => {
                const href = notificationHref(n.entityType, n.entityId);
                const content = (
                  <div
                    className={`px-3 py-2 ${!n.isRead ? "bg-primary/5" : ""}`}
                  >
                    <div className="flex items-start gap-2">
                      {!n.isRead && (
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm leading-tight">{n.title}</p>
                        {n.body && (
                          <p className="truncate text-xs text-muted-foreground">
                            {n.body}
                          </p>
                        )}
                        <p className="text-2xs text-muted-foreground">
                          {formatDateTime(n.createdAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
                return (
                  <li key={n.id} className="border-b border-border last:border-b-0">
                    {href ? (
                      <Link href={href} className="block hover:bg-muted/50">
                        {content}
                      </Link>
                    ) : (
                      content
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t border-border p-2">
          <Link
            href="/notifications"
            className="block rounded-md px-2 py-1.5 text-center text-sm text-primary hover:bg-muted"
          >
            See all
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
