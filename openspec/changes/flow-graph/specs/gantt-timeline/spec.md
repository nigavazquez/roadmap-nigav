## ADDED Requirements

### Requirement: Vista de ramas

El sistema DEBE (MUST) ofrecer, además del Gantt, una vista donde cada proyecto es
una rama que se abre cuando arranca y se une cuando cierra, con el tiempo en
tramos de sprint.

#### Scenario: Ancho es paralelismo

- **WHEN** se abre la vista de ramas
- **THEN** cada sprint muestra cuántas ramas están abiertas en él, y la vista
  indica el máximo y en qué sprint ocurrió

#### Scenario: Carriles reusados

- **WHEN** una rama se une
- **THEN** su carril queda libre para la próxima que se abra, de modo que el ancho
  del grafo refleja lo que corre a la vez y no el total de proyectos

#### Scenario: Lo cancelado no es paralelismo

- **WHEN** un proyecto está cancelado
- **THEN** se dibuja atenuado y no cuenta entre las ramas abiertas

#### Scenario: Punto de partida

- **WHEN** se abre la vista de ramas
- **THEN** arranca mostrando el sprint en curso, con los nombres de las ramas que
  están corriendo en él

### Requirement: Paralelismo contra gente

El sistema DEBE (MUST) mostrar, por sprint, cuántas personas tienen trabajo activo
y en cuántas ramas distintas trabaja cada una en promedio.

#### Scenario: Paralelismo aparente

- **WHEN** el promedio de ramas por persona supera uno y medio
- **THEN** se lo señala, junto con quién toca más ramas en ese sprint

#### Scenario: Sin doble conteo

- **WHEN** se cuentan tareas cerradas o trabajo activo
- **THEN** se consideran sólo las hojas

### Requirement: Lo abierto que ya debió cerrar

El sistema DEBE (MUST) distinguir en la vista de ramas lo hecho, lo que falta según
el plan y lo que pasó su fin comprometido sin cerrar.

#### Scenario: Rama vencida

- **WHEN** un proyecto abierto tiene su fin comprometido en el pasado
- **THEN** su rama llega hasta hoy y el tramo posterior a ese fin se marca como
  vencido

#### Scenario: Rama sin fin

- **WHEN** un proyecto abierto no tiene fin comprometido
- **THEN** su rama llega hasta hoy y se indica que no tiene fecha de fin

### Requirement: Dependencias en la vista de ramas

El sistema DEBE (MUST) dibujar las dependencias entre proyectos, las declaradas y
las que se desprenden de precedencias entre tareas de proyectos distintos, y
señalar las que se violan.

#### Scenario: Sucesora adelantada

- **WHEN** un proyecto arranca en un sprint anterior al cierre de uno del que
  depende
- **THEN** la dependencia se marca como conflicto

### Requirement: Lo que no se dibuja se declara en la vista de ramas

El sistema DEBE (MUST) nombrar los proyectos del alcance que no se pueden dibujar
por no tener ninguna fecha, ni propia ni de sus tareas.

#### Scenario: Proyecto sin fechas

- **WHEN** un proyecto no tiene fechas propias ni tareas con fecha
- **THEN** la vista lo nombra y aclara que no se está mostrando

### Requirement: Lente de agentes

El sistema DEBE (MUST) ofrecer en la vista de ramas una lente donde cada ticket es
una rama que se abre cuando pasa a en curso y se une cuando se completa, en tiempo
continuo y con lo más reciente arriba, y DEBE (MUST) derivarla de las transiciones
de estado y de la bitácora del agente, sin depender de qué orquestador opera los
agentes.

#### Scenario: Etapas del ciclo

- **WHEN** un ticket pasa por en curso, en revisión y completado
- **THEN** su rama distingue el tramo en que se construyó del tramo en que esperó
  revisión

#### Scenario: Rebote de revisión

- **WHEN** un ticket vuelve de en revisión a en curso
- **THEN** se marca en la rama y cuenta como retrabajo

#### Scenario: Movido a mano

- **WHEN** un ticket cambió de estado sin ninguna entrada de bitácora
- **THEN** se lo señala como movido a mano

#### Scenario: Sin rastro no se dibuja

- **WHEN** un ticket abierto no tiene ninguna transición de estado registrada
- **THEN** no se dibuja, y la vista dice cuántos quedaron afuera

### Requirement: Cuellos de botella del trabajo agéntico

El sistema DEBE (MUST) mostrar en la lente de agentes cuántos tickets hay en
construcción por operador, la cola de revisión con su espera más vieja, el ciclo
mediano, la parte del ciclo que se pasó esperando revisión, la tasa de retrabajo y
las sesiones colgadas.

#### Scenario: Palanca, no dispersión

- **WHEN** una persona opera varios tickets en construcción a la vez
- **THEN** se lo informa como tickets por operador, sin señalarlo como problema

#### Scenario: Sesión colgada

- **WHEN** un ticket que movió un agente lleva en construcción más de dos días sin
  transiciones ni entradas de bitácora
- **THEN** se lo marca como sesión colgada

#### Scenario: Esperar no es colgarse

- **WHEN** un ticket lleva días en revisión
- **THEN** no se lo marca como colgado: cuenta en la cola de revisión

### Requirement: Mapa del proyecto

El sistema DEBE (MUST) ofrecer, como lente principal de la vista de ramas, cada
proyecto como un grafo de sus tareas —las precedencias como aristas, las fases
como carriles y las olas de dependencia como columnas— con el estado de cada
tarea y del agente que la trabaja encima.

#### Scenario: Frontera

- **WHEN** una tarea no arrancó y todas sus predecesoras cerraron
- **THEN** se la muestra como lista para tomar, distinta de la que todavía espera
  a otras

#### Scenario: Lo mínimo que falta

- **WHEN** el proyecto tiene precedencias cargadas
- **THEN** el mapa indica cuántas olas quedan en la cadena más larga de lo abierto
  y marca las tareas que están en ella

#### Scenario: Sin precedencias

- **WHEN** el proyecto no tiene precedencias cargadas
- **THEN** todas sus tareas caen en una sola ola y el mapa lo dice, en vez de
  inventar un orden

#### Scenario: Precedencia violada

- **WHEN** una tarea está en curso, en revisión o completada con una predecesora
  abierta
- **THEN** la arista se marca como violada; una tarea bloqueada esperando a su
  predecesora no la viola

#### Scenario: Portafolio

- **WHEN** no se elige un proyecto
- **THEN** cada proyecto abierto se muestra como un grafo en miniatura, sin
  nombres —el proyecto, sus fases y sus tareas como árbol, más sus precedencias—
  con cada tarea pintada según esté hecha, en curso, atrasada, bloqueada o sin
  arrancar, junto a su avance y a la cantidad de agentes construyendo, y lleva a
  su mapa

#### Scenario: Resumen de una tarea en la miniatura

- **WHEN** alguien pasa el cursor por un punto de la miniatura
- **THEN** ve el código y el título de la tarea, su estado, su fecha esperada de
  fin —o que no la tiene— y quién la opera

#### Scenario: Resumen de una fase en la miniatura

- **WHEN** alguien pasa el cursor por el punto de una fase
- **THEN** ve su nombre, cuántas de sus tareas están hechas sobre el total, y
  cuántas están en curso, atrasadas, bloqueadas o sin arrancar

#### Scenario: Atrasada

- **WHEN** una tarea abierta tiene su vencimiento en un día que ya terminó
- **THEN** la miniatura la pinta como atrasada, salvo que esté bloqueada, que
  manda

#### Scenario: En la página del proyecto

- **WHEN** se abre un proyecto con tareas
- **THEN** su página muestra el mismo mapa, con los nombres de sus tareas, antes
  de sus fases

#### Scenario: Desarrollador elegido

- **WHEN** se filtra por un desarrollador
- **THEN** el mapa atenúa lo que no es suyo en vez de quitarlo, para no romper el
  grafo

### Requirement: Grafo de detalle del proyecto

El sistema DEBE (MUST) mostrar, en el detalle de un proyecto, sus tareas como un
diagrama de red —nodos con su código, título, estado, operador, vencimiento,
holgura y retrabajo, unidos por sus precedencias— con las fases como zonas y las
olas como columnas, que se pueda acercar, alejar y desplazar.

#### Scenario: Holgura

- **WHEN** el proyecto tiene precedencias cargadas
- **THEN** cada tarea abierta indica cuántos días puede correrse sin mover el
  final, y las que no tienen holgura se marcan como camino crítico

#### Scenario: Duración de una tarea

- **WHEN** se calcula la holgura
- **THEN** la duración sale de las horas estimadas a ocho por día; sin horas, del
  rango de fechas de la tarea; y sin ninguna de las dos se asume un día y la
  vista dice cuántas tareas quedaron así

#### Scenario: Una estimación que domina

- **WHEN** una sola tarea crítica explica más de la mitad del camino crítico
- **THEN** la vista la nombra y sugiere revisar su estimación

#### Scenario: Qué hacer ahora

- **WHEN** se abre el detalle
- **THEN** al costado se listan las sesiones colgadas, lo que espera revisión y lo
  listo para tomar, cada lista con lo que más destraba primero, y elegir una
  tarea la muestra en el grafo

#### Scenario: Arrancar la sesión

- **WHEN** alguien elige arrancar o retomar una tarea de la lista
- **THEN** se copia el comando que abre la sesión del agente para esa tarea; Roadmap IT
  no lanza agentes por su cuenta
