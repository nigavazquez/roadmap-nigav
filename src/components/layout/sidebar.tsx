"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/shared/brand";
import { BRAND_NAME } from "@/config/brand";
import { NAV_GROUPS } from "./nav";
import type { GlobalRoleName } from "@/config/enums";
import { SquadSwitcher } from "./squad-switcher";

export function Sidebar({
  role,
  squads,
  activeSquadId,
  tribe,
  showFlow = false,
}: {
  role: GlobalRoleName;
  squads: { id: string; name: string }[];
  activeSquadId: string | null;
  tribe: string | null;
  /** Si la persona ve Flow: lo resuelve el servidor con `currentUserSeesFlow`. */
  showFlow?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
      <div className="px-5 pt-4 pb-2">
        <div className="flex items-center gap-2.5">
          <BrandMark className="size-7 text-sidebar-accent-foreground" />
          <p className="text-sm font-semibold tracking-wide text-sidebar-accent-foreground">
            {BRAND_NAME}
          </p>
        </div>
        <div className="mt-3">
          <SquadSwitcher squads={squads} activeSquadId={activeSquadId} tribe={tribe} />
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          /*
            Lo que está en construcción no se ofrece. La ruta sigue viva y se
            llega con el enlace directo —así se la puede seguir trabajando—,
            pero con el equipo adentro una pantalla a medias en el menú se lee
            como una promesa.
          */
          const items = group.items.filter(
            (item) =>
              !item.wip &&
              (!item.adminOnly || role === "ADMIN") &&
              (item.gate !== "flow" || showFlow)
          );
          // Grupos que quedan sin nada: se van enteros, en vez de dejar un
          // título colgado. Gobernanza y Análisis son hoy ese caso.
          if (items.length === 0) return null;

          return (
            <div key={group.title}>
              <p className="px-3 pb-2 text-2xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                {group.title}
              </p>
              <ul className="space-y-1">
                {items.map((item) => {
                  const active =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;

                  if (item.soon) {
                    return (
                      <li key={item.href}>
                        <span className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/40">
                          <Icon className="size-4" />
                          <span className="flex-1">{item.label}</span>
                          <span className="rounded bg-sidebar-accent px-1.5 py-0.5 text-2xs font-medium text-sidebar-foreground/60">
                            Pronto
                          </span>
                        </span>
                      </li>
                    );
                  }

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                      >
                        <Icon className="size-4" />
                        <span className="flex-1">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-accent px-5 py-3 text-2xs text-sidebar-foreground/50">
        Q3 2026 · v0.1
      </div>
    </aside>
  );
}
