import type { LucideIcon } from "lucide-react";
import {
  Ban,
  CalendarDays,
  ChartNoAxesGantt,
  Columns3,
  FileBarChart2,
  Flag,
  FolderKanban,
  GitBranch,
  Inbox,
  Gauge,
  History,
  Plug,
  LayoutDashboard,
  ListTodo,
  Map,
  Presentation,
  Settings,
  Target,
  TriangleAlert,
  Users,
  Users2,
  Zap,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Aún no implementado (se muestra deshabilitado con etiqueta "Pronto"). */
  soon?: boolean;
  /**
   * En construcción: **no aparece en el menú**.
   *
   * La ruta sigue existiendo y se puede entrar con el enlace directo, que es lo
   * que permite seguir trabajándola. Lo que se saca es la invitación a entrar:
   * con el equipo adentro, una pantalla a medias en el menú se lee como una
   * promesa.
   *
   * Distinto de `soon`, que se muestra deshabilitada porque todavía no existe.
   */
  wip?: boolean;
  /** Visible solo para administradores. */
  adminOnly?: boolean;
  /**
   * Visible sólo para quien tiene acceso a esa función, aunque no sea admin.
   * Hoy el único es Flow, que es de Plataforma (ver `lib/flow-access.ts`).
   */
  gate?: "flow";
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

/**
 * Estructura de navegación.
 *
 * Lo marcado `wip` no se muestra: la pantalla existe y se llega por su enlace,
 * pero no se la ofrece. Un grupo cuyos ítems queden todos ocultos desaparece
 * entero, en vez de dejar un título sin nada debajo.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Main",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      // La demanda va antes del roadmap: es lo que lo alimenta.
      { label: "Wishlist", href: "/wishlist", icon: Inbox },
      { label: "Roadmaps", href: "/roadmaps", icon: Map },
      { label: "Projects", href: "/projects", icon: FolderKanban },
      { label: "Tasks", href: "/tasks", icon: ListTodo },
    ],
  },
  {
    title: "Views",
    items: [
      { label: "Kanban", href: "/kanban", icon: Columns3 },
      { label: "Gantt", href: "/gantt", icon: ChartNoAxesGantt },
      // Otra lectura del mismo trabajo: cuánto corre en paralelo y quién lo sostiene.
      { label: "Flow", href: "/flow", icon: GitBranch, gate: "flow" },
      { label: "Calendar", href: "/calendar", icon: CalendarDays },
    ],
  },
  {
    title: "Governance",
    items: [
      { label: "Risks", href: "/risks", icon: TriangleAlert, wip: true },
      { label: "Blockers", href: "/blockers", icon: Ban, wip: true },
      { label: "Urgent requests", href: "/requests", icon: Zap, wip: true },
      { label: "Milestones", href: "/milestones", icon: Flag, wip: true },
      { label: "KPIs", href: "/kpis", icon: Target, wip: true },
    ],
  },
  {
    title: "Analysis",
    items: [
      {
        label: "Executive summary",
        href: "/executive",
        icon: Presentation,
        wip: true,
      },
      { label: "Activity", href: "/activity", icon: History, wip: true },
      {
        label: "Reports",
        href: "/reports",
        icon: FileBarChart2,
        wip: true,
      },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Squads", href: "/admin/squads", icon: Users2, adminOnly: true },
      { label: "Users", href: "/admin/users", icon: Users, adminOnly: true },
      {
        label: "MCP server",
        href: "/admin/mcp",
        icon: Plug,
        adminOnly: true,
      },
      { label: "Capacity", href: "/capacity", icon: Gauge },
    ],
  },
];
