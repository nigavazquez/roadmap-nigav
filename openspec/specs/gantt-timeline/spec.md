# Gantt Timeline Specification

## Purpose

Define la vista temporal del trabajo: qué se dibuja, contra qué se compara y qué
riesgos se señalan. Responde dos preguntas que ninguna otra pantalla contesta —
cuándo choca el trabajo entre sí y cuánto se corrió respecto de lo prometido.

## Requirements

### Requirement: Jerarquía navegable

El sistema DEBE (MUST) mostrar proyectos, fases y tareas como filas anidadas,
colapsables, con acciones para desplegar y contraer todo.

#### Scenario: Contar lo que se esconde

- **WHEN** una fila tiene descendientes
- **THEN** muestra cuántos, para que colapsar no oculte volumen en silencio

#### Scenario: Ir al elemento

- **WHEN** alguien hace clic en el nombre de un proyecto o de una fase
- **THEN** navega a ese elemento

#### Scenario: Abrir una tarea sin perder el contexto

- **WHEN** alguien hace clic en el nombre de una tarea
- **THEN** se abre su detalle sobre el propio Gantt, sin navegar a otra pantalla

### Requirement: Escala configurable

El sistema DEBE (MUST) ofrecer escalas de día, semana y mes, y adaptar la cabecera
a la escala elegida.

#### Scenario: Cabecera legible

- **WHEN** la escala es semana o mes
- **THEN** la fila de días se agrupa u omite, en vez de encimar los números

#### Scenario: Punto de partida

- **WHEN** se abre el Gantt
- **THEN** el desplazamiento horizontal arranca centrado en el día de hoy

### Requirement: Comparación contra la línea base

El sistema DEBE (MUST) congelar el primer plan de una tarea como línea base y
mostrar la desviación respecto de las fechas actuales.

#### Scenario: Primer plan

- **WHEN** una tarea recibe fecha fin por primera vez
- **THEN** ese plan queda registrado como línea base

#### Scenario: Deriva visible

- **WHEN** las fechas de una tarea con línea base se mueven
- **THEN** el Gantt muestra ambas barras

### Requirement: Dependencias y conflictos

El sistema DEBE (MUST) dibujar las relaciones de precedencia entre tareas y señalar
las que se violan.

#### Scenario: Precedencia incumplida

- **WHEN** una tarea sucesora empieza antes de que termine su predecesora
- **THEN** la flecha se marca como conflicto

### Requirement: Trabajo simultáneo

El sistema DEBE (MUST) mostrar cuánto trabajo abierto hay en paralelo por día, y
permitir verlo por responsable.

#### Scenario: Pico de paralelismo

- **WHEN** se abre el Gantt
- **THEN** se muestra la cantidad de tareas abiertas por día y su máximo

#### Scenario: Sin doble conteo

- **WHEN** se cuenta el trabajo simultáneo
- **THEN** se consideran sólo las hojas, no las tareas padre junto con sus hijas

#### Scenario: Vista por persona

- **WHEN** se elige la vista por responsable
- **THEN** cada persona es una fila con su propio máximo de tareas en paralelo

### Requirement: Lo que no se dibuja se declara

El sistema DEBE (MUST) informar cuántas tareas quedan fuera del gráfico por no
tener fechas.

#### Scenario: Tareas sin fechas

- **WHEN** hay tareas sin fechas en el alcance visible
- **THEN** el Gantt indica cuántas son y que no se están mostrando

### Requirement: Ventana de scroll propia

El sistema DEBE (MUST) contener el desplazamiento del gráfico en su propia ventana,
con la cabecera y la columna de nombres fijas.

#### Scenario: Barra siempre alcanzable

- **WHEN** el gráfico tiene más filas de las que entran en pantalla
- **THEN** la barra de desplazamiento horizontal sigue visible sin recorrer la
  página entera

#### Scenario: Referencias fijas

- **WHEN** se desplaza el gráfico
- **THEN** la cabecera de meses y la columna de nombres permanecen visibles
