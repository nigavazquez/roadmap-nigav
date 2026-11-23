## ADDED Requirements

### Requirement: La demanda se junta en rondas por tribu

El sistema DEBE (MUST) agrupar los pedidos en una ronda que pertenece a una tribu y
a un período, y NO DEBE (MUST NOT) permitir más de una ronda sin cerrar por tribu.

#### Scenario: Ronda abierta

- **WHEN** una tribu abre la ronda de un período
- **THEN** los pedidos que se carguen para esa tribu quedan dentro de esa ronda

#### Scenario: Una sola ronda a la vez

- **WHEN** se intenta abrir una segunda ronda en una tribu que ya tiene una sin cerrar
- **THEN** el sistema lo rechaza indicando cuál está abierta

#### Scenario: Cada tribu a su ritmo

- **WHEN** una tribu cierra su ronda
- **THEN** las rondas de las demás tribus no cambian de situación

### Requirement: Cerrar la carga deja los pedidos inmutables

El sistema DEBE (MUST) impedir toda alta y toda modificación de los pedidos de una
ronda cerrada, y DEBE (MUST) reservar el cierre a quien conduce la tribu.

#### Scenario: Alta sobre una ronda cerrada

- **WHEN** alguien intenta cargar un pedido en una tribu cuya ronda está cerrada
- **THEN** el sistema lo rechaza y dice que la carga está cerrada

#### Scenario: Edición sobre una ronda cerrada

- **WHEN** alguien intenta modificar un pedido de una ronda cerrada
- **THEN** el sistema lo rechaza, sin importar su rol

#### Scenario: El pedido que llega tarde

- **WHEN** se carga un pedido para una tribu cuya ronda ya cerró
- **THEN** el sistema ofrece dejarlo para la ronda siguiente en vez de perderlo

### Requirement: Reabrir exige un motivo y queda registrado

El sistema DEBE (MUST) exigir un motivo escrito para reabrir una ronda cerrada, y
DEBE (MUST) conservar ese motivo junto con quién reabrió y cuándo.

#### Scenario: Reapertura sin motivo

- **WHEN** se intenta reabrir una ronda sin escribir el motivo
- **THEN** el sistema lo rechaza

#### Scenario: Reapertura registrada

- **WHEN** se reabre una ronda con su motivo
- **THEN** la ronda vuelve a admitir cambios y queda registrado el motivo, quién lo
  escribió y cuándo

#### Scenario: Historial de reaperturas

- **WHEN** se consulta una ronda que se reabrió más de una vez
- **THEN** se ven todas las reaperturas con su motivo, no sólo la última

### Requirement: El identificador del pedido lo pone el sistema

El sistema DEBE (MUST) asignar el identificador de cada pedido y NO DEBE (MUST NOT)
aceptar uno provisto desde afuera.

#### Scenario: Identificador asignado

- **WHEN** se da de alta un pedido
- **THEN** el sistema le asigna un identificador propio, distinto del de todo otro
  pedido

### Requirement: El puntaje y la prioridad se derivan

El sistema DEBE (MUST) calcular el puntaje de un pedido a partir de su impacto y su
urgencia, y la prioridad a partir del puntaje. Ninguno de los dos DEBE (MUST) ser un
valor que alguien escriba.

#### Scenario: Puntaje

- **WHEN** un pedido tiene impacto y urgencia
- **THEN** su puntaje es la suma de ambos, valiendo 3 el nivel alto, 2 el medio y 1
  el bajo

#### Scenario: Prioridad

- **WHEN** un pedido tiene puntaje
- **THEN** es P1 con puntaje 5 o 6, P2 con 3 o 4, y P3 con 2

#### Scenario: Cambiar la evaluación recalcula

- **WHEN** se modifica el impacto o la urgencia de un pedido
- **THEN** su puntaje y su prioridad quedan recalculados sin intervención

### Requirement: Sin evaluar no es lo mismo que evaluado en bajo

El sistema DEBE (MUST) representar como situación propia el pedido al que le falta
impacto o urgencia, y NO DEBE (MUST NOT) atribuirle puntaje ni prioridad.

#### Scenario: Evaluación incompleta

- **WHEN** un pedido tiene impacto pero no urgencia, o al revés
- **THEN** queda sin evaluar, sin puntaje y sin prioridad

#### Scenario: Distinguible al listar

- **WHEN** se listan los pedidos de una ronda
- **THEN** los que están sin evaluar se distinguen de los de prioridad más baja

### Requirement: El impacto declarado ordena, pero no excluye

El sistema DEBE (MUST) admitir un pedido que no declara ningún OKR ni KPI, DEBE
(MUST) marcarlo como **sin impacto**, y DEBE (MUST) ordenarlo detrás de los que sí
lo declaran.

#### Scenario: Pedido sin OKR ni KPI

- **WHEN** se da de alta un pedido sin OKR ni KPI
- **THEN** el sistema lo acepta y lo marca como sin impacto

#### Scenario: Lugar en la cola

- **WHEN** se propone el orden de una ronda
- **THEN** los pedidos sin impacto quedan detrás de los que declaran uno, cualquiera
  sea su puntaje

#### Scenario: Declararlo después

- **WHEN** se le agrega un OKR o un KPI a un pedido marcado sin impacto
- **THEN** la marca desaparece y el pedido compite por su puntaje

### Requirement: Las dependencias son datos

El sistema DEBE (MUST) registrar por separado la dependencia de un pedido hacia otra
tribu y hacia otro pedido, y NO DEBE (MUST NOT) admitir que un pedido dependa de sí
mismo ni que las dependencias formen un ciclo.

#### Scenario: Dependencia entre tribus

- **WHEN** un pedido declara que depende de otra tribu
- **THEN** la dependencia se elige del catálogo de tribus, no se escribe

#### Scenario: Dependencia entre pedidos

- **WHEN** un pedido declara que depende de otro pedido
- **THEN** la dependencia apunta a un pedido existente

#### Scenario: Dependencia de sí mismo

- **WHEN** se intenta declarar que un pedido depende de sí mismo
- **THEN** el sistema lo rechaza

#### Scenario: Ciclo

- **WHEN** una dependencia nueva cerraría un ciclo entre pedidos
- **THEN** el sistema la rechaza y nombra los pedidos que forman el ciclo

#### Scenario: Lo que no es ni tribu ni pedido

- **WHEN** un pedido depende de algo externo, como un proveedor o un sistema de
  terceros
- **THEN** queda como nota aparte, sin mezclarse con las dependencias resueltas

### Requirement: Priorizar produce un orden que respeta las dependencias

El sistema DEBE (MUST) proponer un orden de los pedidos de una ronda en el que
ninguno quede por delante de aquello que lo bloquea, y DEBE (MUST) permitir que
quien conduce la tribu lo ajuste.

El orden NO DEBE (MUST NOT) exigir que la carga esté cerrada. Cerrar vuelve
inmutable la ronda entera: es un acto con consecuencias, y no algo que se haga
para destrabar una pantalla. Lo que se pierde ordenando con la carga abierta —que
el orden quede viejo si entra un pedido— se avisa, no se previene.

#### Scenario: Orden propuesto

- **WHEN** se prioriza una ronda
- **THEN** el sistema propone una secuencia donde cada pedido va después de los
  pedidos de los que depende

#### Scenario: Ordenar con la carga abierta

- **WHEN** se ordena una ronda que todavía admite pedidos
- **THEN** el sistema lo permite, y avisa que el orden puede quedar viejo si
  entra uno nuevo

#### Scenario: Ajuste manual

- **WHEN** quien conduce mueve un pedido por encima de algo que lo bloquea
- **THEN** el sistema avisa y pide confirmación, y lo permite si se confirma

#### Scenario: Lo que desbloquea sube

- **WHEN** dos pedidos tienen el mismo puntaje y uno habilita a otros
- **THEN** el que habilita a otros se propone primero

#### Scenario: Dependencia de una tribu que no cerró

- **WHEN** un pedido depende de una tribu cuya ronda sigue abierta
- **THEN** el sistema lo señala como comprometido antes de tiempo

### Requirement: Los campos con catálogo no aceptan texto libre

El sistema DEBE (MUST) resolver contra un catálogo la tribu, el área que pide, las
tribus de las que se depende, el tamaño, el impacto, la urgencia, el solicitante y
el responsable.

#### Scenario: Persona

- **WHEN** se indica un solicitante o un responsable
- **THEN** se elige una persona del sistema, no se escribe su nombre

#### Scenario: Área que pide

- **WHEN** se indica desde qué área viene el pedido
- **THEN** se elige del catálogo de áreas, que es distinto del catálogo de tribus

#### Scenario: Sin responsable

- **WHEN** un pedido todavía no tiene responsable
- **THEN** el campo queda vacío, y no se lo suple con una nota escrita

### Requirement: Dónde está un pedido y qué se decidió son dos cosas

El sistema DEBE (MUST) registrar por separado la situación de un pedido dentro del
embudo y la decisión terminal que se tomó sobre él, y DEBE (MUST) exigir el
fundamento de esas decisiones.

#### Scenario: Duplicado

- **WHEN** se marca un pedido como duplicado
- **THEN** hay que indicar de cuál es duplicado

#### Scenario: Descartado

- **WHEN** se descarta un pedido
- **THEN** hay que indicar el motivo

#### Scenario: Terminal sin evaluar

- **WHEN** se descarta un pedido que nadie evaluó
- **THEN** el sistema lo permite, porque descartar no exige haber puntuado

### Requirement: Un pedido no es trabajo planificado

El sistema NO DEBE (MUST NOT) mostrar los pedidos en el tablero ni en la línea de
tiempo, ni contarlos en la capacidad, mientras no se hayan convertido en trabajo.

#### Scenario: Fuera de las vistas de ejecución

- **WHEN** se consulta el tablero o la línea de tiempo
- **THEN** los pedidos que todavía no se convirtieron no aparecen

#### Scenario: Priorizar no es planificar

- **WHEN** un pedido queda primero en el orden de su ronda
- **THEN** sigue siendo un pedido, y no consume capacidad de nadie
