## 1. El servicio

- [x] 1.1 `movePhaseToProject`, conservando el identificador de la fase
- [x] 1.2 Arrastrar las tareas de la fase y todo su subárbol
- [x] 1.3 Recalcular avance y horas de los dos proyectos
- [x] 1.4 Rechazar el cruce de roadmap y el destino igual al origen
- [x] 1.5 Auditoría con origen y destino

## 2. Superficies

- [x] 2.1 Herramienta `move_phase` en el MCP, autorizando sobre los dos proyectos
- [x] 2.2 Selector de proyecto en el diálogo de edición de fase
- [x] 2.3 Que el selector no aparezca si el roadmap tiene un solo proyecto
- [x] 2.4 El permiso se pide también sobre el destino

## 3. Pruebas

- [x] 3.1 Fase vacía: se muda y conserva identidad y descripción
- [x] 3.2 Fase con trabajo: se mudan las tareas y el subárbol, incluida la subtarea sin fase escrita
- [x] 3.3 Las horas se van de un proyecto y llegan al otro
- [x] 3.4 No cruza de roadmap y no acepta el mismo proyecto
- [x] 3.5 Queda constancia en la auditoría

## 4. Cierre

- [x] 4.1 `openspec validate --specs --strict` en verde
- [x] 4.2 Typecheck, lint y pruebas en verde
- [ ] 4.3 Mover en producción la fase "Signal en AWS" al proyecto "Cuenta organizacional AWS", que es el caso que originó esto
