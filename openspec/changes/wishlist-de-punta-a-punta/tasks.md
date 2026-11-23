## 1. Reglas del dominio, sin base

Primero lo que se puede probar sin base ni interfaz, que además es donde están las
reglas con más consecuencias.

- [x] 1.1 Catálogos en `src/config/demand.ts`: niveles de impacto y urgencia, tamaños S–XXL con su glosa **separada del valor**, y situaciones de la ronda. Edge-safe: sin Prisma ni `server-only`
- [x] 1.2 Catálogo de áreas que piden en `src/config/areas.ts`, con los 19 valores reales de la planilla (Finance, CEO, Producto, Comercial / Marketplace, Canal Tradicional, WebApp…)
- [x] 1.3 Tabla de equivalencias entre la grafía de tribu de la planilla y `TRIBES` de `src/config/squads.ts` (`Plataforma`→`Platforms`, `Revenue & Growth + Digital Product`→`Revenue&Growth and Digital Products`, `Finance & ERP`→`Finance&ERP`, y las restantes)
- [x] 1.4 `demandScore` y `demandPriority` en `src/lib/business.ts` como funciones puras: puntaje = impacto + urgencia (alto 3, medio 2, bajo 1); P1 con 5–6, P2 con 3–4, P3 con 2; nulo si falta alguno
- [x] 1.5 Generalizar `findCycles()` de `src/modules/process-templates/validation.ts` para recibir el grafo por parámetro, **sin cambiar su comportamiento actual** ni romper `tests/unit/process-template-validation.test.ts`
- [x] 1.6 Extraer de `scheduleForward()` (`src/modules/process-templates/plan.ts`) el orden topológico, separado del cálculo de fechas — **resuelto distinto**: el recorrido quedó en `dependencyLayers()` de `src/lib/graph.ts`, documentado como el mismo cálculo hacia adelante con duración 1. `scheduleForward` no se tocó: es código probado y cargado de casos reales, y reescribirlo para compartir una primitiva lo habría oscurecido sin ganar nada
- [x] 1.7 Función de orden propuesto: capas por dependencia y, dentro de cada capa, impacto declarado → puntaje → cuántos desbloquea → penalización por tribu abierta
- [x] 1.8 `src/lib/similarity.ts`: similitud por trigramas normalizados sobre título + problema, con umbral configurable
- [x] 1.9 Umbral de brecha de estimación como función pura (por defecto, el doble o la mitad)
- [x] 1.10 Pruebas unitarias de 1.4 a 1.9 con los datos reales de la planilla: las nueve combinaciones de puntaje, la evaluación a medias, el ciclo `W-044/45/47 → W-017`, la auto-referencia de `W-018`, y los títulos repetidos (`API MP to BQ` ×4, `NS to BQ` ×3)

## 2. Modelo y migración

- [x] 2.1 Modelo de la ronda: tribu, año, trimestre, situación, fecha y autor del cierre, borrado lógico
- [x] 2.2 Índice único parcial: una sola ronda sin cerrar por tribu, `WHERE "deletedAt" IS NULL`
- [x] 2.3 Modelo de la reapertura: ronda, motivo obligatorio, autor, fecha
- [x] 2.4 Modelo del pedido con **todos** los campos de la planilla, incluidos el área que pide y la nota de curación; referencia de OKR y nota de KPI **opcionales**; orden dentro de la ronda; disposición con su fundamento
- [x] 2.5 Modelo de dependencia entre pedidos, con unicidad del par
- [x] 2.6 Modelos de la estimación: trabajo del agente (situación, latido, consumo, costo, fuentes), tarea propuesta con sus referencias y sus horas propuestas, sesión, voto y estimación acordada con motivo de brecha
- [x] 2.7 Índices para los filtros de la vista: ronda, tribu, prioridad, orden
- [x] 2.8 Migración a mano con `ENABLE ROW LEVEL SECURITY` para las ocho tablas, como exige `access-and-audit`
- [x] 2.9 Verificar que la migración aplica sobre una base limpia y que no toca ninguna tabla existente — verificado replicando **toda la historia** de migraciones sobre un PostgreSQL 18 descartable: aplican, RLS queda activo en las nueve tablas, y el único desvío de esquema son dos índices de `Project` que ya estaban sin declarar

## 3. Permisos

- [x] 3.1 Acciones nuevas en `src/lib/rbac/permissions.ts`: `wishlist:create`, `wishlist:triage`, `wishlist:round:manage`, `estimation:vote`, `estimation:close`
- [x] 3.2 Restablecer el mecanismo de acciones abiertas a cualquier sesión, que se retiró con el embudo anterior, para que `wishlist:create` lo pueda un Stakeholder
- [x] 3.3 Asignar las demás: cerrar, reabrir, priorizar y disparar estimación a quien conduce la tribu; votar al Developer; el Stakeholder no vota
- [x] 3.4 Pruebas en `tests/unit/permissions.test.ts`, incluyendo que el Stakeholder puede pedir y no puede estimar

## 4. La ronda y su candado

- [x] 4.1 Módulo `src/modules/wishlist-rounds/` con los cinco archivos del patrón
- [x] 4.2 Abrir ronda, rechazando una segunda sin cerrar en la misma tribu
- [x] 4.3 Cerrar ronda: sella la fecha de cierre y **bloquea toda escritura** sobre sus pedidos
- [x] 4.4 Reabrir exigiendo motivo, calcando la cadena de bloquear una tarea (`BlockTaskDialog` → `blockTaskAction` → `service.blockTask`): diálogo con textarea obligatorio, la acción valida que no esté vacío, el servicio lo persiste **y** lo audita
- [x] 4.5 Un pedido cargado con la ronda cerrada se ofrece para la ronda siguiente, no se pierde — el servicio lo rechaza diciendo que entra en la próxima; ofrecerlo en la interfaz es parte de 7.1
- [x] 4.6 Pruebas de integración del ciclo: abrir, cerrar, rechazar escritura, reabrir con motivo, ver el historial de reaperturas

## 5. Captura

- [x] 5.1 Módulo `src/modules/wishlist/` con los cinco archivos del patrón
- [x] 5.2 Identificador del pedido asignado por el sistema, nunca aceptado desde afuera
- [x] 5.3 Esquema de validación: exige título, problema, tribu, área y solicitante; impacto y urgencia opcionales; puntaje y prioridad derivados en el alta y en cada edición que los toque
- [x] 5.4 Formulario con todos los campos de la planilla, con el solicitante precargado de la sesión y cambiable, y selectores donde la planilla tenía texto libre
- [x] 5.5 Marcar **sin impacto** el pedido que no declara ni OKR ni KPI, y quitar la marca cuando se declara uno
- [x] 5.6 Dependencias: a tribu desde el catálogo, a pedido contra un pedido existente, rechazando la auto-referencia y el ciclo con el mensaje que nombra el lazo
- [x] 5.7 Disposición: duplicado exige el original, descarte exige el motivo, y descartar no exige haber evaluado
- [x] 5.8 Pruebas de integración de la captura, la derivación, las dependencias y la disposición

## 6. Priorización

- [x] 6.1 Consulta del orden propuesto para una ronda cerrada, usando 1.7
- [ ] 6.2 Vista de priorización con arrastre, que persiste el orden
- [ ] 6.3 Aviso y confirmación al mover un pedido por encima de algo que lo bloquea
- [ ] 6.4 Tablero de dependencias cruzadas: qué pedidos esperan a otra tribu y en qué situación está esa ronda
- [x] 6.5 Pruebas: el orden propuesto respeta las dependencias; el que desbloquea a otros va primero ante igual puntaje; los sin impacto quedan al final

## 7. Vista y navegación

- [x] 7.1 Página de la wishlist: ronda vigente, tabla densa y paginada, filtros por situación, prioridad y tribu que sobrevivan a la navegación
- [x] 7.2 Distinguir visualmente lo que está sin evaluar de lo que tiene prioridad baja, y no mostrarle puntaje
- [x] 7.3 Entrada **arriba de Roadmaps** en `src/components/layout/nav.ts`, sin `wip`
- [x] 7.4 Estado vacío que explique cómo entra un pedido
- [ ] 7.5 Confirmar por consulta que ningún pedido sin convertir aparece en tablero, línea de tiempo ni capacidad

## 8. Superficie MCP

- [x] 8.1 Lecturas acotadas por tribu con `tribesInScope()`: rondas, ronda, pedidos
- [x] 8.2 Alta de pedido a través del servicio, para que valgan la validación y la derivación
- [x] 8.3 **Alerta de duplicado**: buscar parecidos en la ronda de esa tribu y, si los hay, no escribir y devolverlos; exigir confirmación explícita para crear igual
- [x] 8.4 Rechazar el alta cuando la ronda está cerrada, con un mensaje que lo diga
- [x] 8.5 Curación por MCP: tribu, responsable, dependencias, disposición
- [x] 8.6 Personas por correo, sin exponer borrado, lecturas marcadas como tales
- [x] 8.7 Pruebas en `tests/integration/`, incluyendo que un parecido de otra tribu **no** se ofrece como duplicado
- [x] 8.8 Actualizar `docs/mcp.md` con las herramientas nuevas

## 9. Fuentes y agente

- [ ] 9.1 Sumar `@anthropic-ai/sdk` y las variables de entorno de la cuenta de servicio, con la funcionalidad **apagada por defecto**
- [ ] 9.2 Adaptador de repositorios de la org de GitHub, de sólo lectura
- [ ] 9.3 Adaptador de transcripciones en Drive, de sólo lectura, que devuelve vacío sin romper cuando no hay material
- [ ] 9.4 Adaptador de infraestructura
- [ ] 9.5 Adaptador de historial de la propia aplicación: trabajo parecido ya hecho, estimado contra real
- [ ] 9.6 Agente con herramientas de lectura acotada y salida estructurada: tareas, subtareas, horas propuestas, tipo de trabajo y referencias
- [ ] 9.7 Caché de prompt sobre el contexto estable de la tribu, verificando que efectivamente se lea de caché
- [ ] 9.8 Declarar por fuente qué aportó y qué no; **no** proponer desglose cuando ninguna aportó nada
- [ ] 9.9 Registrar modelo, consumo y costo de cada corrida
- [ ] 9.10 Trabajo en segundo plano: cola en base, un solo consumidor, latido, y reencolado al arrancar de lo que quedó a medias
- [ ] 9.11 Techo de gasto configurable que frena la cola al alcanzarse
- [ ] 9.12 Pruebas con las fuentes apagadas: la corrida declara que no tuvo contexto y no inventa

## 10. Sesión de estimación en vivo

- [x] 10.1 Ampliar el módulo `src/modules/estimation/` —donde ya viven los factores de productividad— con sesión, votos y estimación acordada
- [ ] 10.2 Canal de eventos por SSE, con publicador en memoria, y respaldo por sondeo si el canal se cae — **pendiente**: hoy la sesión se actualiza al recargar. Sin esto, dos personas votando a la vez no se ven entre sí hasta navegar
- [ ] 10.3 Excluir `text/event-stream` de la compresión en el `Caddyfile`
- [x] 10.4 Votación en horas por tarea propuesta, un voto por persona y tarea, con el último válido
- [x] 10.5 Antes de revelar: se ve quién votó y **no** cuánto, ni la propuesta del agente
- [x] 10.6 Revelación simultánea de los votos del equipo y, recién ahí, de la propuesta del agente
- [x] 10.7 Cierre de la sesión: guarda la acordada, congela la propuesta al lado, y exige motivo si la brecha supera el umbral
- [ ] 10.8 Ofrecer como referencia el estimado por factor de productividad, que ya existe, junto a las dos cifras
- [x] 10.9 Pruebas de integración de la sesión completa, incluyendo que las horas del agente no se sirven antes de revelar
- [ ] 10.10 Verificación manual con dos navegadores **detrás de Caddy**, que es donde el buffering aparece

## 11. Conversión a trabajo

- [ ] 11.1 Extraer de `instantiateTemplate()` la función que escribe el árbol de fases y tareas, sin cambiar el comportamiento de la instanciación de plantillas
- [ ] 11.2 Convertir un pedido estimado: crea las tareas y subtareas con las horas acordadas, en transacción todo-o-nada, con código y línea base
- [ ] 11.3 Traducir las dependencias entre pedidos a relaciones de precedencia entre tareas, cuidando la dirección
- [ ] 11.4 Rechazar la conversión si la sesión sigue abierta, y rechazar la segunda conversión señalando el trabajo que ya existe
- [ ] 11.5 Pruebas de integración de la conversión y de sus dos rechazos

## 12. Cierre

- [ ] 12.1 `openspec validate --specs --strict` en verde
- [ ] 12.2 `npm run typecheck`, `npm run lint` y `npm test` en verde
- [ ] 12.3 Recorrer los escenarios de las cuatro especificaciones uno por uno y confirmar que cada uno tiene una prueba o una verificación manual anotada
- [ ] 12.4 Una corrida real del agente contra un pedido del Q3 ya estimado a mano, comparando lo propuesto con lo que el equipo había dicho
- [ ] 12.5 Decidir qué pasa con `openspec/changes/unplanned-work/`, que describe la misma conversión a trabajo: reescribirla sobre esta base o archivarla
