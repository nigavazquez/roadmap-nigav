import type { GlobalRoleName } from "@/config/enums";

/**
 * Acciones (capacidades) del sistema. La lectura general está permitida a todo
 * usuario autenticado; aquí modelamos las acciones que requieren autorización.
 */
export type Action =
  | "roadmap:create"
  | "roadmap:update"
  | "roadmap:delete"
  | "project:create"
  | "project:update"
  | "project:delete"
  | "project:member:manage"
  | "phase:manage"
  | "task:create"
  | "task:update"
  | "task:delete"
  | "task:status:change"
  | "risk:manage"
  | "blocker:manage"
  | "milestone:manage"
  | "kpi:manage"
  | "comment:create"
  | "attachment:manage"
  | "user:manage"
  | "squad:manage"
  | "settings:manage"
  | "capacity:manage"
  | "report:view"
  // Embudo de demanda
  /** Pedir. Abierta a cualquier sesión: ver `OPEN_ACTIONS`. */
  | "wishlist:create"
  /** Curar un pedido: tribu, responsable, dependencias, disposición. */
  | "wishlist:triage"
  /** Abrir, cerrar y reabrir la ronda, ordenarla y mandar a estimar. */
  | "wishlist:round:manage"
  /** Estimar en una sesión del equipo. */
  | "estimation:vote"
  /** Revelar y cerrar la sesión, y registrar el motivo de la brecha. */
  | "estimation:close"
  /**
   * Definir el proceso del que salen los proyectos de una tribu: el catálogo
   * de plantillas. No es un eje nuevo —el alcance sigue siendo la tribu— sino
   * una acción más, un paso antes de `project:create`.
   */
  | "template:manage"
  /**
   * Crear, ver y revocar las credenciales MCP propias. No es `settings:manage`:
   * gestionar lo propio no es configurar el sistema. La credencial hereda los
   * permisos de quien la usa, así que emitirla uno mismo no le da nada nuevo.
   */
  | "mcp:credential:self";

/**
 * Todo lo que hace falta saber para autorizar: el rol.
 *
 * Tenía tres campos más —el rol dentro del proyecto, si la persona figuraba en
 * `Squad.leadId`, y si el recurso era propio—. Los tres se fueron con el mismo
 * argumento: el rol por proyecto sólo se podía asignar al invitar a alguien, así
 * que no era administrable; `leadId` decía lo mismo que un rol pero en otro
 * lugar; y `isOwnResource` sólo servía para restringir al COLLABORATOR, que ya
 * no existe.
 *
 * Lo que acota a cada rol **no vive acá**: es el techo de alcance, que se aplica
 * en `assertCan` antes de preguntar por el permiso. Un Technical Lead puede
 * crear roadmaps; puede crearlos *en su tribu* porque el techo lo dice.
 */
export interface PermissionContext {
  globalRole: GlobalRoleName;
}

/**
 * Lo que puede un Developer: armar y ejecutar el trabajo de su tribu.
 *
 * Crea, modifica y borra proyectos, fases, tareas y subtareas —que autorizan con
 * las acciones de tarea—, comenta, adjunta y marca bloqueos. Antes no abría
 * proyectos ni fases ni borraba, y cada una de esas cosas esperaba a un lead
 * aunque la decidiera el equipo; el borrado es lógico y auditado, así que no
 * protegía nada que no se pudiera recuperar.
 *
 * Lo que sigue siendo de quien conduce es planificar alrededor del trabajo y
 * comprometerlo hacia afuera: roadmaps, integrantes, hitos, riesgos, KPIs,
 * capacidad, plantillas y el embudo.
 */
const DEVELOPER_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  "project:create",
  "project:update",
  "project:delete",
  "phase:manage",
  "task:create",
  "task:update",
  "task:delete",
  "task:status:change",
  "blocker:manage",
  "comment:create",
  "attachment:manage",
  "report:view",
  // Estimar es del equipo que va a hacer el trabajo. Cerrar la sesión no: eso
  // fija el número que después se compromete.
  "estimation:vote",
  // Usar Roadmap IT desde un asistente sin pedirle la llave a un administrador.
  "mcp:credential:self",
]);

/**
 * Lo que puede un Technical Lead: conducir el trabajo de su tribu.
 *
 * Todo lo del Developer, más los roadmaps, los integrantes de cada proyecto, lo
 * que se planifica alrededor —hitos, riesgos, KPIs, capacidad— y la priorización
 * de los pedidos que le llegan.
 */
const TECHNICAL_LEAD_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  ...DEVELOPER_ACTIONS,
  "roadmap:create",
  "roadmap:update",
  "roadmap:delete",
  "project:member:manage",
  "risk:manage",
  "milestone:manage",
  "kpi:manage",
  "capacity:manage",
  "wishlist:triage",
  "wishlist:round:manage",
  "estimation:close",
  // Quien conduce el trabajo de la tribu define de qué etapas se arma. Un
  // Developer instancia el proceso, pero no lo escribe: una plantilla mal
  // escrita se copia en todos los proyectos que vengan.
  "template:manage",
]);

/** Lo único que puede un Stakeholder además de mirar. */
const VIEW_ACTIONS: ReadonlySet<Action> = new Set<Action>(["report:view"]);

/**
 * Acciones que puede ejecutar cualquier persona con sesión, sin depender de su
 * rol.
 *
 * Existe por el embudo de demanda: quien tiene el dolor no es quien lo prioriza,
 * y si dar de alta un pedido exigiera un rol, la gente vuelve a la planilla. Se
 * evalúa antes que el rol para que también pueda un STAKEHOLDER —que de lo
 * contrario sólo tiene lectura— porque los pedidos los levantan justamente los
 * líderes de área.
 *
 * La regla no se contradice: "el Stakeholder no modifica el trabajo", y un
 * pedido no es trabajo sino una solicitud para que otro lo priorice. No toca
 * tareas, ni proyectos, ni prioridades, ni estimaciones.
 */
const OPEN_ACTIONS: ReadonlySet<Action> = new Set<Action>(["wishlist:create"]);

/** Qué habilita cada rol. El orden de las ramas de `can` importa; ver ahí. */
const BY_ROLE: Record<GlobalRoleName, ReadonlySet<Action>> = {
  ADMIN: new Set<Action>(),
  TECHNICAL_LEAD: TECHNICAL_LEAD_ACTIONS,
  DEVELOPER: DEVELOPER_ACTIONS,
  STAKEHOLDER: VIEW_ACTIONS,
};

/**
 * Determina si un usuario puede ejecutar una acción.
 *
 * Función pura y central: la usan tanto la interfaz (para ocultar controles)
 * como el servidor (`assertPermission`). Responde por el **permiso** nada más.
 * El **alcance** —hasta dónde llega— lo resuelve `assertCan`, que es por donde
 * pasan las dos superficies, la aplicación y el servidor MCP.
 */
export function can(action: Action, ctx: PermissionContext): boolean {
  // Administrador: acceso total.
  if (ctx.globalRole === "ADMIN") return true;

  /*
    Abiertas a cualquier sesión, antes del rol. Va primero porque es la única
    escritura que le queda al Stakeholder, y su rama devuelve y corta.
  */
  if (OPEN_ACTIONS.has(action)) return true;

  return BY_ROLE[ctx.globalRole]?.has(action) ?? false;
}

export const isAdmin = (role: GlobalRoleName) => role === "ADMIN";

/**
 * Quién conduce: puede abrir y cerrar el trabajo de su tribu.
 *
 * Se expone para la interfaz, que necesita decidir si muestra un control sin
 * nombrar una acción concreta. La autorización de verdad la hace `can`.
 */
export const leads = (role: GlobalRoleName) =>
  role === "ADMIN" || role === "TECHNICAL_LEAD";

export const canReadAll = (role: GlobalRoleName) =>
  role === "ADMIN" || role === "STAKEHOLDER";
