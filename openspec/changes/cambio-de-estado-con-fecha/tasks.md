## 1. El dominio acepta el día del hecho

- [x] 1.1 Agregar a `setTaskStatus` (`src/modules/tasks/service.ts`) un día
      opcional del hecho, interpretado como fecha «sólo día» en la zona del
      negocio con el mismo criterio que el resto del sistema
- [x] 1.2 Usar ese día donde hoy se usa `now` para sellar el inicio real y el
      fin real, conservando que el inicio se sella una sola vez
- [x] 1.3 Derivar las horas utilizadas del tramo real declarado, sin tocar
      `workingHoursBetween`
- [x] 1.4 Rechazar el día futuro y el día anterior al inicio real al cerrar,
      con un error de dominio que diga cuál de las dos condiciones falló
- [x] 1.5 Sumar el día del hecho a la entrada de actividad del cambio de estado,
      sin perder el instante del registro

## 2. El historial lo muestra

- [x] 2.1 Que el formateo de actividad (`src/lib/activity-format.ts`) diga las
      dos fechas cuando el hecho se declaró, y una sola cuando no
- [x] 2.2 Verificar que el panel de la tarea lo muestre sin cambios de layout

## 3. La superficie del MCP

- [x] 3.1 Agregar el parámetro opcional al esquema de entrada de
      `set_task_status`, como fecha `YYYY-MM-DD`, con una descripción que
      explique para qué sirve
- [x] 3.2 Pasarlo al dominio y devolver el error de validación como error
      accionable, según el requisito de errores del servidor MCP
- [x] 3.3 Confirmar que el formulario de la tarea sigue mostrando las fechas
      reales deshabilitadas: este cambio no las vuelve editables

## 4. Pruebas

- [x] 4.1 Cubrir los escenarios nuevos del spec de `task-management`: arranque y
      cierre con día pasado, día futuro rechazado, cierre anterior al inicio
      rechazado
- [x] 4.2 Cubrir que sin día declarado el comportamiento es idéntico al actual,
      incluida la derivación de horas
- [x] 4.3 Cubrir el historial con y sin día declarado
- [x] 4.4 Cubrir la herramienta del MCP: sella en el día declarado, y rechaza
      con motivo cuando no es válido

## 5. Verificación sobre datos reales

- [x] 5.1 `openspec validate --specs --strict` en verde
- [x] 5.2 `npm run typecheck`, `npm run lint` y la suite de pruebas en verde
- [ ] 5.3 Desplegar y sellar el RFQ de `TENS & EMS` en 2026-09-07, comprobando
      el fin real, las horas utilizadas y el historial
- [ ] 5.4 Dejar anotado en la bitácora de esa tarea que la fecha vino de la
      planilla NPI-2026, fila 11, celda S11
