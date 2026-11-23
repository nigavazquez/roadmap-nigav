"use client";

import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UserMenu } from "./user-menu";
import { NAV_GROUPS } from "./nav";
import {
  NotificationBell,
  type NotificationItem,
} from "@/components/notifications/notification-bell";
import type { GlobalRoleName } from "@/config/enums";
import { BRAND_NAME } from "@/config/brand";

function titleFromPath(pathname: string): string {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        return item.label;
      }
    }
  }
  return BRAND_NAME;
}

interface HeaderProps {
  user: {
    name: string | null;
    email: string;
    image: string | null;
    role: GlobalRoleName;
  };
  unreadCount: number;
  notifications: NotificationItem[];
}

export function Header({ user, unreadCount, notifications }: HeaderProps) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-6">
      {/*
        Dónde estoy, no cómo se llama la página. El título de verdad lo pone
        `PageHeader` dentro del contenido, y es el `h1`. Antes acá había otro
        `h1` con el mismo texto: la página decía su nombre dos veces, y encima
        el de arriba era más chico que el de abajo, así que la jerarquía
        quedaba dada vuelta. Esta barra sobrevive al scroll y sirve de ancla de
        ubicación; por eso se queda, pero como cromo y no como encabezado.
      */}
      <p className="text-sm font-medium text-muted-foreground">
        {titleFromPath(pathname)}
      </p>

      <div className="ml-auto hidden items-center lg:flex">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search…"
            aria-label="Search"
            className="h-9 w-56 rounded-md border border-input bg-card pl-8 pr-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      <div className="ml-auto lg:ml-2">
        <NotificationBell unreadCount={unreadCount} items={notifications} />
      </div>
      <ThemeToggle />
      <UserMenu {...user} />
    </header>
  );
}
