## 1. Las herramientas

- [x] 1.1 `update_project` con fechas, estado, prioridad, responsable y objetivo
- [x] 1.2 `update_roadmap` con período; las fechas no se mandan, se derivan
- [x] 1.3 `update_phase` con nombre y descripción
- [x] 1.4 Las tres hacen merge sobre lo que ya está, como `update_task`
- [x] 1.5 Los estados salen de los catálogos, no escritos a mano en la herramienta
- [x] 1.6 Fuera de alcance se responde como inexistente

## 2. El bug del período

- [x] 2.1 El rango se arma en horario argentino, como el resto de la aplicación
- [x] 2.2 Exportar el desfase en vez de repetirlo, para que no se puedan separar
- [ ] 2.3 Volver a guardar los roadmaps existentes para que recalculen su rango

## 3. Pruebas

- [x] 3.1 Editar un proyecto no borra lo que no se manda — el riesgo central
- [x] 3.2 No se puede completar un proyecto con una tarea crítica abierta: la regla del dominio se hereda
- [x] 3.3 Cambiar el período de un roadmap recalcula sus fechas, y da el día correcto
- [x] 3.4 Editar el nombre de una fase no toca su descripción
- [x] 3.5 No se edita un proyecto ni un roadmap de otra tribu

## 4. Cierre

- [x] 4.1 `openspec validate --specs --strict` en verde
- [x] 4.2 Typecheck, lint y pruebas en verde
- [x] 4.3 Actualizar `docs/mcp.md`
