## ADDED Requirements

### Requirement: Lo que entra por una puerta se convierte en trabajo

El sistema DEBE (MUST) permitir convertir en trabajo un pedido, un reporte de
defecto o un ítem priorizado, y DEBE (MUST) conservar de qué entrada salió.

#### Scenario: Convertir

- **WHEN** se acepta un pedido o un reporte
- **THEN** se crea trabajo dentro de un roadmap, y desde ese momento se planifica,
  se asigna y se sigue como cualquier otro

#### Scenario: Con proyecto relacionado

- **WHEN** lo que entra tiene relación con un proyecto existente
- **THEN** el trabajo se crea dentro de ese proyecto

#### Scenario: Sin proyecto relacionado

- **WHEN** no tiene relación con ningún proyecto
- **THEN** se crea un proyecto propio, en vez de alojarlo en uno que no le
  corresponde

#### Scenario: De dónde salió

- **WHEN** se mira el trabajo que produjo una conversión
- **THEN** se llega a la entrada que lo originó, con quién lo pidió y cuándo

#### Scenario: Convertir una sola vez

- **WHEN** una entrada ya fue convertida
- **THEN** el sistema no permite convertirla de nuevo, y lleva al trabajo que ya
  produjo

#### Scenario: La entrada sigue su curso

- **WHEN** se convierte una entrada
- **THEN** su estado refleja que fue atendida, sin dejar de ser el registro de que
  alguien lo pidió

### Requirement: Toda entrada declara su clase y su origen

El sistema DEBE (MUST) registrar si lo que entra es un pedido o un defecto, y si
viene de dentro o de fuera del área.

#### Scenario: Clase

- **WHEN** se registra una entrada
- **THEN** hay que indicar si es un pedido o un defecto

#### Scenario: Origen

- **WHEN** se registra una entrada
- **THEN** hay que indicar si es interna o externa

#### Scenario: Severidad de un defecto

- **WHEN** la entrada es un defecto
- **THEN** hay que indicar su severidad, y se traslada al trabajo que produzca

#### Scenario: Consulta por origen

- **WHEN** se consultan las entradas de un período
- **THEN** se pueden separar las internas de las externas

### Requirement: Quien pide es una persona del sistema

El sistema DEBE (MUST) resolver contra las personas del sistema a quien hace un
pedido o reporta un defecto, y NO DEBE (MUST NOT) aceptarlo como texto escrito.

#### Scenario: Persona

- **WHEN** se registra quién pide
- **THEN** se elige una persona del sistema, no se escribe su nombre

#### Scenario: Pedido de afuera

- **WHEN** el pedido viene de fuera del área y quien lo trae no está en el sistema
- **THEN** se registra a la persona del área que lo canaliza, y el origen queda
  como externo
