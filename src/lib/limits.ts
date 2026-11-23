/**
 * Techos de las vistas que traen todo.
 *
 * El tablero, el Gantt y el calendario no paginan: cargan el recorte entero y
 * lo serializan al navegador. Con los datos de hoy no duele, pero el volumen no
 * lo pone la app —lo pone el import de Azure DevOps—, y una vista sin techo es
 * una consulta que puede tumbar la instancia el día que alguien importe un año
 * entero.
 *
 * El techo no reemplaza al filtro: 500 filas ya son más de las que se pueden
 * mirar. Lo que hace es que el caso malo sea "esto está recortado, afiná" en
 * vez de una pantalla que no vuelve.
 */
export const VIEW_LIMIT = 500;

/**
 * Si la consulta llegó al techo.
 *
 * Puede dar un falso positivo cuando el total es exactamente el techo, y por
 * eso el aviso dice "puede haber más" y no "hay más": preferimos avisar de
 * menos que mentir sobre lo que se está viendo. Saber el total exacto costaría
 * un `count` en cada carga y no cambia lo que hay que hacer, que es filtrar.
 */
export function hitLimit(rows: { length: number }): boolean {
  return rows.length >= VIEW_LIMIT;
}
