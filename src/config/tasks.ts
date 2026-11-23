/**
 * Límites del árbol de tareas.
 *
 * Vive en `config` y no en el service porque lo necesitan las dos puntas: el
 * dominio para validar y la UI para no ofrecer una acción que va a fallar.
 * Edge-safe: no importar Prisma ni server-only acá.
 */

/**
 * Profundidad máxima: 0 = tarea, 1 = subtarea.
 *
 * La subtarea es el nivel hoja: no admite subtareas propias. Un árbol más
 * profundo vuelve ilegible el avance —que sale de las subtareas cerradas— y
 * convierte el listado del proyecto en una maraña de sangrías.
 */
export const MAX_TASK_DEPTH = 1;

/**
 * Subtareas por tarea. El tope existe porque el avance sale de las subtareas
 * cerradas: cada una vale 1/N, y con N grande los números dejan de moverse.
 */
export const MAX_SUBTASKS = 8;

/**
 * Etiquetas por tarea.
 *
 * El tope no es burocracia: las etiquetas se dibujan como chips en la tarjeta
 * del tablero y en la fila del listado, y a partir de una decena la tarjeta deja
 * de leerse. Azure DevOps no pone tope y se ve.
 */
export const MAX_TASK_TAGS = 10;

/**
 * Caracteres del nombre de una etiqueta.
 *
 * Una etiqueta es una palabra o dos. Lo que no entra en cuarenta caracteres es
 * una descripción, y para eso está la descripción de la tarea.
 */
export const MAX_TAG_NAME = 40;
