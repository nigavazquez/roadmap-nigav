## 1. Modelo

- [x] 1.1 Quitar `squadId` y la relación con `Squad` de `Sprint`
- [x] 1.2 Cambiar la unicidad de `(squadId, year, number)` a `(year, number)`
- [x] 1.3 Migración a mano que informe cuántas tareas pierden su sprint, las
      libere, borre sprints y capacidades, y recree índices

## 2. Dominio

- [x] 2.1 `generateSprintsForYear` deja de recibir squad
- [x] 2.2 El anclaje a sprints existentes usa el número **guardado**, que es el
      que define la unicidad, y no uno derivado de las fechas

## 3. Consultas y servicios

- [x] 3.1 La derivación del sprint por fecha fin deja de acotar por squad
- [x] 3.2 La validación de un sprint fijado a mano pasa a ser "existe" en vez de
      "es de mi squad"
- [x] 3.3 La capacidad mueve el filtro de squad de los sprints a las tareas
- [x] 3.4 `list_sprints` del MCP deja de acotar por squad

## 4. Interfaz

- [x] 4.1 Configuración: sacar el selector de squad y la columna de squad
- [x] 4.2 La generación pide sólo el año

## 5. Verificación

- [x] 5.1 Reemplazar los tests de aislamiento por squad por uno que afirme que el
      calendario es compartido
- [x] 5.2 Suite completa en verde
