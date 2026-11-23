# Capacity Planning Specification

## Purpose

Define cómo se agregan las horas del trabajo desglosado, cómo se comparan contra
la disponibilidad declarada de cada persona y cómo se declara lo que no está
estimado. Es la diferencia con medir capacidad tarea por tarea: acá el total de
una fase es la suma de lo que cuelga de ella.
## Requirements
### Requirement: Las horas suben por el árbol

El sistema DEBE (MUST) agregar las horas de las tareas hijas en la fase y en el
proyecto, tomando por cada tarea el mayor entre sus horas propias y la suma de
sus hijas.

La demanda de un sprint y la del backlog DEBEN (MUST) seguir la misma regla:
cada tarea aporta sólo la parte de su estimación que sus hijas no cubren —sus
horas propias menos las de sus hijas, nunca menos de cero—, imputada a su
responsable.

#### Scenario: Padre con estimación propia

- **WHEN** una tarea estimada en 92 horas tiene subtareas que suman 25
- **THEN** aporta 92 horas, no 117 ni 25

#### Scenario: Sin doble conteo

- **WHEN** se totaliza una fase
- **THEN** se suman sólo las tareas raíz de esa fase, porque las subtareas ya
  están contadas dentro de su padre

#### Scenario: Sprint con un árbol desglosado

- **WHEN** una tarea de 92 horas y sus subtareas, que suman 25, están todas en el
  mismo sprint
- **THEN** la demanda del sprint suma 92 horas, no 117
- **AND** cada subtarea suma sus horas a su responsable, y el responsable del
  padre recibe las 67 que todavía no están desglosadas

#### Scenario: Desglose que supera al padre

- **WHEN** las subtareas de una tarea de 20 horas suman 30
- **THEN** el padre no suma demanda propia y mandan las 30 horas de las subtareas

#### Scenario: Backlog sin doble conteo

- **WHEN** una tarea y sus subtareas están en el backlog sin sprint
- **THEN** el total del backlog las cuenta con la misma regla que el sprint

### Requirement: La cobertura se declara

El sistema DEBE (MUST) mostrar cuántas de las tareas consideradas tienen
estimación, junto a todo total de horas.

#### Scenario: Total con cobertura

- **WHEN** se muestran las horas de una fase o de un sprint
- **THEN** se indica cuántas tareas están estimadas sobre el total

#### Scenario: No se inventan números

- **WHEN** una tarea no tiene horas cargadas
- **THEN** el sistema no le asigna una estimación por defecto

### Requirement: Semáforo de carga por persona

El sistema DEBE (MUST) comparar la demanda de cada persona en un sprint contra sus
horas disponibles declaradas y señalar el resultado.

#### Scenario: Sobrecarga

- **WHEN** la demanda supera las horas disponibles
- **THEN** la persona se marca en rojo

#### Scenario: Al límite

- **WHEN** la demanda supera el 85% de las horas disponibles sin excederlas
- **THEN** la persona se marca en amarillo

#### Scenario: Sin capacidad declarada

- **WHEN** una persona no tiene horas disponibles cargadas para el sprint
- **THEN** no se le calcula semáforo, en vez de asumir un valor

### Requirement: El backlog no consume capacidad

El sistema DEBE (MUST) excluir del cálculo de capacidad el trabajo sin sprint, y
mostrarlo aparte con su propio total.

#### Scenario: Bloque separado

- **WHEN** se muestra la capacidad de un sprint
- **THEN** el trabajo sin sprint aparece en un bloque aparte con sus horas

### Requirement: Sólo el trabajo vivo consume capacidad

El sistema DEBE (MUST) excluir del cálculo las tareas completadas y canceladas.

#### Scenario: Tarea cerrada

- **WHEN** una tarea del sprint pasa a COMPLETADA
- **THEN** deja de sumar a la demanda de su responsable

### Requirement: Estimación asistida

El sistema DEBE (MUST) sugerir un estimado ajustado por tipo de trabajo, con
factores configurables, y no sugerir nada cuando no hay estimación base.

#### Scenario: Sugerencia con trazabilidad

- **WHEN** una tarea tiene horas cargadas y un tipo de trabajo
- **THEN** el sistema muestra el estimado sugerido y de dónde salió: base, tipo
  y factor aplicado

#### Scenario: Sin base no hay sugerencia

- **WHEN** una tarea no tiene horas cargadas
- **THEN** no se muestra estimado sugerido

### Requirement: Las personas del squad son las que reciben capacidad

El sistema DEBE (MUST) repartir la capacidad de un squad entre las personas que
pertenecen a ese squad, y NO DEBE (MUST NOT) ampliar esa lista a personas de
otros squads cuando el squad activo no tiene miembros asignados.

Como el calendario de sprints es común a toda el área, la disponibilidad de un
sprint vista desde un squad DEBE (MUST) ser sólo la de las personas de ese squad,
y el sistema NO DEBE (MUST NOT) aceptar capacidad para una persona fuera del squad
activo.

#### Scenario: Miembros del squad

- **WHEN** se planifica la capacidad con un squad activo
- **THEN** las personas ofrecidas son las que pertenecen a ese squad

#### Scenario: Squad sin miembros

- **WHEN** el squad activo no tiene ninguna persona asignada
- **THEN** el sistema lo dice —nombra el squad y señala que hay que asignarle
  personas— en vez de mostrar una lista vacía
- **AND** no completa el hueco con personas de otros squads, porque repartir
  horas entre gente ajena no es un recorte de más sino un número equivocado

#### Scenario: Sin squad activo

- **WHEN** se planifica sin un squad puntual elegido
- **THEN** se consideran las personas de todo el alcance permitido

#### Scenario: Capacidad de otro squad en el mismo sprint

- **WHEN** otro squad cargó horas disponibles para su gente en un sprint
- **THEN** la vista del squad activo no suma esas horas a su disponibilidad ni
  muestra a esas personas por haberlas cargado

#### Scenario: Responsable de afuera

- **WHEN** una persona de otro squad es responsable de una tarea del squad en el
  sprint
- **THEN** aparece con su demanda, sin disponibilidad ni semáforo

#### Scenario: Cargar capacidad a alguien de afuera

- **WHEN** se intenta cargar capacidad a una persona que no pertenece al squad
  activo
- **THEN** el sistema lo rechaza y no guarda nada

### Requirement: Cada squad elige su modelo de capacidad

El sistema DEBE (MUST) permitir que cada squad mida su capacidad por horas o por
atención humana, con el modelo por horas como valor por defecto. El modelo por
atención DEBE (MUST) aplicarse sólo cuando se mira un squad puntual que lo eligió.

#### Scenario: Squad nuevo o existente

- **WHEN** un squad no eligió modelo
- **THEN** su capacidad se mide por horas

#### Scenario: Vista de varios squads

- **WHEN** se mira la capacidad de una tribu o de toda el área
- **THEN** rige el modelo por horas, aunque alguno de los squads haya elegido el
  modelo por atención

### Requirement: El modo por horas no cambia

El sistema DEBE (MUST) mostrar y calcular la capacidad de un squad en modo por
horas igual que antes de existir el modo por atención, y NO DEBE (MUST NOT)
agregarle métricas de atención.

#### Scenario: Squad por horas

- **WHEN** se mira la capacidad de un squad en modo por horas
- **THEN** cada sprint muestra demanda contra capacidad en horas, con la tabla de
  asignado, disponible, carga y semáforo
- **AND** no aparecen WIP, tamaños ni KTLO

### Requirement: WIP por persona con tope

En modo por atención, el sistema DEBE (MUST) contar los frentes en curso de cada
persona del squad y compararlos contra el tope del squad, que por defecto es 3.

Un frente es una tarea en curso o en revisión cuyo responsable es la persona, que
no es KTLO y que no cuelga de un padre también en curso a cargo de la misma
persona. Las tareas bloqueadas NO DEBEN (MUST NOT) contar.

#### Scenario: Por debajo del tope

- **WHEN** una persona tiene menos frentes que el tope
- **THEN** se marca en verde

#### Scenario: En el tope

- **WHEN** una persona tiene exactamente tantos frentes como el tope
- **THEN** se marca en ámbar

#### Scenario: Por encima del tope

- **WHEN** una persona tiene más frentes que el tope
- **THEN** se marca en rojo

#### Scenario: Subtarea dentro de un frente

- **WHEN** una persona tiene en curso una tarea y una de sus subtareas
- **THEN** cuentan como un solo frente

#### Scenario: Revisar también es atención

- **WHEN** una tarea de la persona está en revisión
- **THEN** cuenta como frente

### Requirement: El sprint se compone por tamaño

En modo por atención, el sistema DEBE (MUST) mostrar cuántas tareas abiertas del
sprint hay de cada tamaño, cuántas no tienen tamaño y cuántas son L sin dividir,
sin contar las de KTLO.

#### Scenario: Tareas sin tamaño

- **WHEN** hay tareas del sprint sin tamaño
- **THEN** se avisa cuántas son, en lugar del aviso de tareas sin horas

#### Scenario: L sin dividir

- **WHEN** una tarea de tamaño L no tiene subtareas
- **THEN** se cuenta como L sin dividir

### Requirement: El KTLO se mide contra el foco

En modo por atención, el sistema DEBE (MUST) registrar por persona y sprint las
horas de KTLO planificadas y reales, junto a las horas de foco disponibles, y
mostrar el KTLO en horas y como porcentaje del foco.

#### Scenario: Con foco cargado

- **WHEN** una persona tiene foco y KTLO cargados para el sprint
- **THEN** se muestra su KTLO en horas y como porcentaje de su foco

#### Scenario: Sin foco cargado

- **WHEN** una persona no tiene foco cargado
- **THEN** su foco se muestra como "—" y no se calcula el porcentaje de KTLO

#### Scenario: Sólo planificado

- **WHEN** hay KTLO planificado y todavía no hay real
- **THEN** se usa el planificado y se indica que lo es

#### Scenario: KTLO alto

- **WHEN** el KTLO de una persona supera el 40 % de su foco
- **THEN** su estado pasa a ámbar, aunque su WIP esté en verde

### Requirement: El flujo se mide con las fechas reales

En modo por atención, el sistema DEBE (MUST) mostrar cuántas tareas del squad se
completaron dentro del rango del sprint y la mediana de días hábiles entre el
arranque y el cierre reales, por tamaño.

#### Scenario: Tarea cerrada sin arranque real

- **WHEN** una tarea completada no tiene fecha real de arranque
- **THEN** cuenta como cerrada pero no entra en la mediana, y se informa aparte

### Requirement: La página explica cómo leerse

En modo por atención, el sistema DEBE (MUST) mostrar arriba de la página un cuadro
que explica las métricas y sus umbrales. El cuadro se puede colapsar, y el sistema
recuerda la elección de cada persona en su navegador.

#### Scenario: Colapsar el cuadro

- **WHEN** alguien colapsa el cuadro y vuelve a la página
- **THEN** el cuadro sigue colapsado

### Requirement: Las personas dadas de baja no reciben carga

El sistema NO DEBE (MUST NOT) mostrar en la capacidad a una persona dada de baja,
ni sumar la disponibilidad que tenga declarada. Su trabajo DEBE (MUST) seguir a la
vista: en horas, como trabajo sin responsable activo; en atención, sus frentes en
curso se informan aparte para que se reasignen, sin contar como WIP de nadie.

#### Scenario: Persona dada de baja con trabajo en el sprint

- **WHEN** una persona dada de baja sigue siendo responsable de tareas del sprint
- **THEN** no aparece en la tabla de capacidad
- **AND** las horas de esas tareas cuentan como trabajo sin responsable activo

#### Scenario: Frentes de una persona dada de baja

- **WHEN** en modo por atención una persona dada de baja tiene tareas en curso
- **THEN** esas tareas no suman WIP y la pantalla avisa cuántas son para que se
  reasignen

#### Scenario: Disponibilidad de una persona dada de baja

- **WHEN** una persona dada de baja tiene horas disponibles cargadas en un sprint
- **THEN** esas horas no suman a la disponibilidad del sprint

