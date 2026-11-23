<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Especificaciones

`openspec/specs/` es la fuente de verdad del **comportamiento** de la app: qué
tiene que hacer, no cómo está hecho. Antes de cambiar una regla del dominio,
leé la capacidad correspondiente; si el cambio altera lo que la spec promete,
la spec se actualiza en el mismo trabajo.

| Capacidad | De qué habla |
|---|---|
| `task-management` | Jerarquía, estados, fechas reales, criterios, bloqueos |
| `task-collaboration` | Comentarios y menciones, bitácora del agente, historial, enlaces, relaciones |
| `sprint-planning` | Numeración por año, derivación del sprint, backlog |
| `capacity-planning` | Agregación de horas, cobertura, semáforo, estimación asistida |
| `kanban-board` | Columnas, arrastre, colores, filtros |
| `gantt-timeline` | Escalas, línea base, dependencias, paralelismo |
| `project-templates` | Catálogo de procesos por tribu, instanciación, ramificación por destino |
| `access-and-audit` | Ingreso, permisos, RLS, borrado lógico, auditoría |
| `mcp-server` | Superficie con la que un asistente opera la app |
| `gmail-source` | Conexión personal a Gmail, búsqueda acotada, borradores sin envío |

Los `docs/*.md` siguen siendo el registro de **por qué** algo quedó así, con los
números que respaldan cada decisión. Las specs dicen qué, los docs dicen por qué.

Flujo para un cambio: `/opsx:propose` → `/opsx:apply` → `/opsx:archive`, que
sincroniza las specs. `openspec validate --specs --strict` tiene que pasar.
