# Project Templates Specification

## Purpose

Define el catálogo de procesos de cada tribu y qué pasa cuando un proyecto nace
de uno de ellos: qué describe una plantilla, quién elige aplicarla, cómo se
convierte en fases y tareas propias del proyecto y cómo se ramifica el trabajo
que cambia según el país de destino. La plantilla es la forma del proceso; el
proyecto instanciado es trabajo suyo, que se edita sin volver atrás.

## Requirements

### Requirement: La plantilla pertenece a una tribu

El sistema DEBE (MUST) asociar cada plantilla de proceso a exactamente una tribu,
y NO DEBE (MUST NOT) ofrecerla a proyectos de otra.

La plantilla es la definición del proceso de esa tribu. Que sea de la tribu y no
del squad es lo que permite que dos squads que comparten tribu arranquen sus
proyectos del mismo proceso.

#### Scenario: Catálogo de la tribu

- **WHEN** se consulta el catálogo de plantillas
- **THEN** se devuelven las de la tribu consultada, y ninguna de otra

#### Scenario: Plantilla de otra tribu

- **WHEN** se intenta instanciar en un proyecto una plantilla de una tribu que no
  es la suya
- **THEN** el sistema la rechaza indicando a qué tribu pertenece esa plantilla

### Requirement: La plantilla describe el árbol de trabajo

El sistema DEBE (MUST) permitir que una plantilla describa fases, tareas y
subtareas, y que cada tarea lleve responsable, duración en días, dependencias con
otras tareas de la misma plantilla y criterios de aceptación.

La duración se expresa en **días de calendario**, que es tiempo transcurrido. La
plantilla NO DEBE (MUST NOT) cargar horas estimadas: una espera de un tercero
dura semanas sin consumir esfuerzo de nadie, y tratarla como esfuerzo falsearía la
capacidad.

#### Scenario: Una tarea de la plantilla lleva su definición

- **WHEN** se consulta una tarea de una plantilla
- **THEN** se obtienen su fase, su responsable, su duración en días, sus
  dependencias y sus criterios de aceptación

#### Scenario: La plantilla no carga esfuerzo

- **WHEN** se instancia una plantilla
- **THEN** las tareas creadas quedan sin horas estimadas
- **AND** la capacidad de las personas no cambia por haber instanciado

### Requirement: La plantilla se valida al guardarse

El sistema DEBE (MUST) hacer cumplir en la plantilla las mismas reglas de
jerarquía que rigen para el trabajo, y rechazarla al guardarla en vez de al
instanciarla.

Una plantilla inválida que se descubre al instanciar deja al proyecto a medio
crear; descubrirla al guardarla la deja en manos de quien la escribió.

#### Scenario: Más de un nivel de subtarea

- **WHEN** se guarda una plantilla con una subtarea colgada de otra subtarea
- **THEN** el sistema la rechaza indicando que el árbol admite un solo nivel

#### Scenario: Tope de hermanas

- **WHEN** una tarea de la plantilla tiene más de ocho subtareas
- **THEN** el sistema rechaza la plantilla indicando el máximo

#### Scenario: Dependencias circulares

- **WHEN** las dependencias de la plantilla forman un ciclo
- **THEN** el sistema la rechaza nombrando las tareas que lo forman

#### Scenario: Una tarea de primer nivel necesita fase

- **WHEN** la plantilla declara una tarea de primer nivel sin fase
- **THEN** el sistema la rechaza indicando que toda tarea cuelga de una fase

### Requirement: Elegir plantilla al crear un proyecto

El sistema DEBE (MUST) ofrecer, al crear un proyecto, las plantillas de la tribu
de ese proyecto, y DEBE (MUST) ofrecer siempre la opción de crearlo vacío.

El sistema NO DEBE (MUST NOT) aplicar una plantilla sin que alguien la elija.

#### Scenario: La tribu tiene catálogo

- **WHEN** se crea un proyecto cuya tribu tiene plantillas
- **THEN** se ofrecen esas plantillas y también la opción de proyecto vacío

#### Scenario: La tribu no tiene catálogo

- **WHEN** se crea un proyecto cuya tribu no tiene ninguna plantilla
- **THEN** el alta es la misma que antes de existir las plantillas, sin ningún
  paso ni elección adicional

#### Scenario: Proyecto vacío

- **WHEN** alguien elige crear el proyecto vacío
- **THEN** el proyecto nace sin fases ni tareas, y sin plantilla de origen

### Requirement: La tribu del proyecto se deriva

El sistema DEBE (MUST) resolver la tribu de un proyecto recorriendo su roadmap y
el squad de ese roadmap, y NO DEBE (MUST NOT) pedirla por separado al crear el
proyecto.

Es la misma cadena de la que ya sale la visibilidad: sólo hay una respuesta
correcta y preguntarla habilita contestar otra.

#### Scenario: Squad con una tribu

- **WHEN** el squad del roadmap declara una sola tribu
- **THEN** se ofrecen las plantillas de esa tribu

#### Scenario: Squad con varias tribus

- **WHEN** el squad del roadmap declara más de una tribu
- **THEN** se ofrece la unión de los catálogos de todas ellas, indicando de qué
  tribu es cada plantilla

#### Scenario: Squad sin tribu

- **WHEN** el squad del roadmap no declara ninguna tribu
- **THEN** no se ofrece ninguna plantilla y el proyecto se crea vacío

### Requirement: Instanciar produce una copia propia

El sistema DEBE (MUST) crear, al instanciar una plantilla, fases y tareas que
pertenecen al proyecto, y que se editan, se borran y se amplían sin afectar a la
plantilla ni a ningún otro proyecto.

#### Scenario: El proyecto nace con el árbol

- **WHEN** se crea un proyecto a partir de una plantilla
- **THEN** el proyecto tiene las fases y tareas que la plantilla describe, con su
  responsable, sus dependencias y sus criterios de aceptación

#### Scenario: Editar el proyecto no toca la plantilla

- **WHEN** se edita, se borra o se agrega una tarea en un proyecto instanciado
- **THEN** la plantilla queda igual
- **AND** los demás proyectos creados con esa plantilla quedan igual

#### Scenario: Editar la plantilla no toca los proyectos

- **WHEN** se modifica una plantilla
- **THEN** los proyectos ya creados con ella quedan igual

### Requirement: El proyecto recuerda de dónde nació

El sistema DEBE (MUST) registrar en el proyecto qué plantilla y qué versión de
esa plantilla se instanciaron, y DEBE (MUST) conservarlos aunque después se
edite el árbol o se retire la plantilla.

Sin esto no se puede contrastar un proyecto en curso contra el proceso vigente, y
la deriva vuelve a ser invisible.

#### Scenario: Origen visible

- **WHEN** se consulta un proyecto creado a partir de una plantilla
- **THEN** se indica la plantilla y la versión con la que nació

#### Scenario: Proyecto sin plantilla

- **WHEN** se consulta un proyecto creado vacío
- **THEN** no se indica plantilla de origen, y eso no es un error

#### Scenario: La plantilla cambia después

- **WHEN** la plantilla se modifica y pasa a una versión nueva
- **THEN** el proyecto sigue indicando la versión con la que nació

### Requirement: Las fechas planificadas salen del arranque

El sistema DEBE (MUST) calcular las fechas planificadas de las tareas
instanciadas a partir de la fecha de inicio del proyecto, encadenando las
duraciones según las dependencias de la plantilla.

#### Scenario: Cálculo hacia adelante

- **WHEN** se instancia una plantilla en un proyecto con fecha de inicio
- **THEN** cada tarea recibe inicio y fin planificados derivados de esa fecha, su
  duración y sus dependencias

#### Scenario: Trabajo en paralelo

- **WHEN** dos tareas de la plantilla dependen de la misma predecesora
- **THEN** ambas arrancan el mismo día, sin encadenarse entre sí

#### Scenario: Proyecto sin fecha de inicio

- **WHEN** se instancia una plantilla en un proyecto sin fecha de inicio
- **THEN** las tareas se crean sin fechas planificadas, y el Gantt las declara
  como trabajo que no se dibuja

### Requirement: Las etapas que dependen del país se ramifican por destino

El sistema DEBE (MUST) permitir marcar una tarea de la plantilla como **por
destino**, declarando para cada país si aplica y cuánto dura, y DEBE (MUST)
crear al instanciarla una subtarea por cada destino del proyecto donde aplique.

El proyecto declara sus destinos. Un mismo producto se certifica distinto y viaja
distinto según a dónde va, y qué se ramifica depende también del producto: un
electrodoméstico necesita ensayo para Argentina y muestra para México, y un
dispositivo médico no necesita ninguno de los dos.

#### Scenario: Una etapa por destino se abre en ramas

- **WHEN** se instancia una tarea marcada por destino en un proyecto con tres
  destinos, y la tarea aplica a los tres
- **THEN** la tarea se crea con una subtarea por destino, cada una con la duración
  declarada para ese destino

#### Scenario: La etapa no aplica a un destino

- **WHEN** la tarea no aplica a uno de los destinos del proyecto
- **THEN** no se crea la subtarea de ese destino
- **AND** se crean las de los destinos donde sí aplica

#### Scenario: La etapa no aplica a ningún destino del proyecto

- **WHEN** una tarea por destino no aplica a ninguno de los destinos del proyecto
- **THEN** la tarea no se crea

#### Scenario: Proyecto sin destinos declarados

- **WHEN** se instancia una plantilla en un proyecto que no declara destinos
- **THEN** las tareas por destino se crean sin ramas, con la duración que la
  plantilla declara como general

#### Scenario: Una rama no se puede subdividir

- **WHEN** se guarda una plantilla con una tarea por destino que además declara
  subtareas propias
- **THEN** el sistema la rechaza indicando que la rama por destino ocupa el único
  nivel de subtarea

#### Scenario: Más destinos que hermanas admitidas

- **WHEN** un proyecto declara más destinos que el tope de subtareas por tarea
- **THEN** el sistema rechaza la instanciación indicando el máximo

### Requirement: Las dependencias se encadenan dentro de la rama

El sistema DEBE (MUST) resolver una dependencia entre dos tareas por destino
contra la rama del mismo destino, y DEBE (MUST) resolverla contra la tarea padre
cuando alguno de los dos extremos no se ramifica.

Sin esto, el despacho a México esperaría la certificación de Argentina y todos los
destinos saldrían a la venta el mismo día, que no es lo que pasa.

#### Scenario: Rama contra rama

- **WHEN** una tarea por destino depende de otra tarea por destino
- **THEN** la rama de cada destino depende de la rama de ese mismo destino

#### Scenario: Rama contra tarea común

- **WHEN** una tarea por destino depende de una tarea que no se ramifica
- **THEN** cada rama depende de esa tarea

#### Scenario: Tarea común contra etapa ramificada

- **WHEN** una tarea que no se ramifica depende de una tarea por destino
- **THEN** depende de la tarea padre, y por lo tanto espera a que terminen todas
  sus ramas

#### Scenario: Destinos con fechas distintas

- **WHEN** dos destinos tienen duraciones distintas en la misma cadena
- **THEN** cada uno recibe su propia fecha de fin, y pueden terminar en días
  distintos

### Requirement: Retirar una plantilla no rompe lo que nació de ella

El sistema DEBE (MUST) permitir retirar una plantilla del catálogo sin afectar a
los proyectos creados con ella, y NO DEBE (MUST NOT) ofrecerla para proyectos
nuevos una vez retirada.

#### Scenario: Plantilla retirada

- **WHEN** se retira una plantilla del catálogo
- **THEN** deja de ofrecerse al crear proyectos
- **AND** los proyectos que nacieron de ella conservan su árbol y su origen
