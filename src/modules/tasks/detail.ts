import type { Option } from "@/modules/projects/form-values";
import type { TagVM } from "@/modules/tags/queries";
import type { TaskFormValues } from "./form-values";

/**
 * Todo lo que el panel de una tarea necesita para mostrarse **y** para
 * editarse, en una sola forma.
 *
 * Antes el detalle traía sólo lo que se lee y editar era otra pantalla, porque
 * el formulario necesitaba las fases del proyecto y la lista de usuarios y eso
 * no estaba cargado en el Gantt ni en el listado global. La consecuencia era
 * que "Editar" te sacaba de la vista en la que estabas. Las opciones viajan
 * acá: son tres listas cortas, se resuelven al abrir el panel —no por fila— y
 * con eso la edición deja de necesitar un cambio de página.
 */
export interface TaskDetail {
  id: string;
  values: TaskFormValues;
  projectId: string;
  projectName: string;
  phaseName: string | null;
  sprintName: string | null;
  ownerName: string | null;
  blockerReason: string | null;
  parentId: string | null;
  parentTitle: string | null;
  /**
   * Número con el que se nombra la tarea afuera de la aplicación — hoy, el del
   * work item de Azure DevOps de donde vino.
   *
   * Se muestra porque es lo único que se puede decir en voz alta: el id interno
   * es un cuid y el título cambia. `null` en las tareas creadas acá, que
   * todavía no tienen número propio.
   */
  externalId: string | null;
  /** A dónde lleva ese número, si el sistema de origen lo publica. */
  externalUrl: string | null;
  /**
   * El código con el que se nombra la tarea: `PLAT-12`.
   *
   * Es el número de la tarea, y `externalId` pasó a ser de dónde vino. Antes el
   * único número era el de Azure DevOps, así que las tareas creadas acá no
   * tenían ninguno y no había forma de nombrarlas.
   */
  code: string | null;
  /** Las etiquetas puestas, en el orden en que se las puso. */
  tags: TagVM[];
  /** Cuántas subtareas cuelgan: decide si el avance es derivado o propio. */
  subtaskCount: number;
  /** Si esta persona puede escribir sobre la tarea. Lo resuelve el servidor. */
  canEdit: boolean;
  /**
   * Quién está mirando. Viaja con el detalle porque el panel es un componente
   * de cliente y no tiene sesión: la conversación necesita saber cuáles
   * comentarios son propios para ofrecer borrarlos.
   */
  currentUserId: string;
  options: {
    users: Option[];
    phases: Option[];
    sprints: Option[];
    /**
     * El catálogo de etiquetas del alcance, lo más usado primero, para
     * autocompletar. `value` es el slug y `label` el nombre como se escribió.
     */
    tags: Option[];
  };
  /**
   * Lo que llena las solapas.
   *
   * Viaja con el detalle y no se pide al abrir cada solapa porque los
   * contadores de las pestañas se ven desde el primer momento: cargarlo después
   * dejaría los números en blanco hasta que alguien haga clic, que es
   * exactamente cuando dejan de servir. Son cinco consultas en paralelo, todas
   * por índice.
   */
  collab: {
    /** Conversación entre personas, con respuestas anidadas un nivel. */
    comments: CommentVM[];
    /** Bitácora del asistente: cronológica, sin anidar y sin formulario. */
    agentLog: LogEntryVM[];
    /** Historial de cambios, ya redactado en lenguaje de la aplicación. */
    activity: ActivityVM[];
    /** Enlaces asociados. No son archivos subidos: el sistema guarda direcciones. */
    links: LinkVM[];
    /** Las subtareas que cuelgan, para la solapa de relaciones. */
    subtasks: { id: string; title: string; status: string }[];
  };
}

export interface AuthorVM {
  id: string;
  name: string | null;
  email: string;
}

export interface CommentVM {
  id: string;
  content: string;
  createdAt: string;
  author: AuthorVM;
  replies: Omit<CommentVM, "replies">[];
}

export interface LogEntryVM {
  id: string;
  content: string;
  createdAt: string;
  author: AuthorVM;
}

export interface ActivityVM {
  id: string;
  createdAt: string;
  /** Ya redactado; la pantalla sólo lo muestra. */
  text: string;
  /** `null` = lo hizo un proceso, no una persona. Se dice, no se esconde. */
  actorName: string | null;
}

export interface LinkVM {
  id: string;
  url: string;
  fileName: string | null;
  createdAt: string;
}
