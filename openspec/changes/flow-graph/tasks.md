## 1. Disposición

- [x] 1.1 Función pura en `src/modules/flow/layout.ts`: tramos, ramas, carriles, marcas y métricas por tramo
- [x] 1.2 Tramos a partir de los sprints, con quincenas si el calendario está vacío
- [x] 1.3 Tests unitarios en `tests/unit/flow-layout.test.ts`

## 1b. Lente de agentes

- [x] 1b.1 Función pura en `src/modules/flow/agentic.ts`: traza por etapas, carriles, días y métricas
- [x] 1b.2 Tests unitarios en `tests/unit/flow-agentic.test.ts`
- [x] 1b.3 Consulta de tickets con transiciones y bitácora
- [x] 1b.4 Grafo con el tiempo continuo, alto de cada día según lo que pasó en él

## 1c. Mapa del proyecto

- [x] 1c.1 Función pura en `src/modules/flow/map.ts`: olas, carriles, frontera, camino crítico, aristas
- [x] 1c.2 Tests unitarios en `tests/unit/flow-map.test.ts`
- [x] 1c.3 Portafolio con avance por estado y mapa de un proyecto con aristas medidas sobre las tarjetas
- [x] 1c.5 El mapa en la página del proyecto, desplegable, antes de las fases
- [x] 1c.6 Miniatura del portafolio como grafo dispuesto por fuerzas, calculado en el servidor, con avance vertical y agentes
- [x] 1c.4 Filtros de proyecto y desarrollador en las tres lentes

## 1d. Grafo de detalle

- [x] 1d.1 Camino crítico con duraciones (CPM) y holgura por tarea en `map.ts`
- [x] 1d.2 Disposición del diagrama de red en `detail-layout.ts`: olas, zonas por fase, baricentro, sub-columnas
- [x] 1d.3 Grafo con zoom, desplazamiento, minimapa y leyenda; nodos con todo el detalle
- [x] 1d.4 Cola de qué hacer ahora, con foco en el grafo y comando para arrancar la sesión
- [x] 1d.5 Aviso cuando una sola estimación domina el camino crítico
- [ ] 1d.6 Repetición en el tiempo (reproducir cómo se encendió el grafo)
- [ ] 1d.7 Cargar precedencias arrastrando entre nodos, y propuestas de un agente

## 2. Datos

- [x] 2.1 Consulta acotada por squad y roadmap, con el mismo techo que el Gantt
- [x] 2.2 Dependencias declaradas entre proyectos y derivadas de `PRECEDES` entre tareas

## 3. Vista

- [x] 3.1 Página `/flow` con filtro de roadmap y ventana de 3, 6 o 12 meses
- [x] 3.2 Grafo en SVG, con las métricas por sprint a la izquierda y los nombres a la derecha
- [x] 3.3 Aislar una rama y sus dependencias al pasar el cursor; abrir el proyecto al hacer clic
- [x] 3.4 Entrada en la navegación, junto al Gantt

## 4. Validación

- [x] 4.1 Datos de demostración en local (`scripts/seed-flow-demo.ts`)
- [ ] 4.2 Mirarla con los datos reales de Plataforma antes de mergear
- [ ] 4.3 Confirmar que el orquestador en uso opera por el MCP de Roadmap IT (transiciones y bitácora); si no, definir cómo reporta
