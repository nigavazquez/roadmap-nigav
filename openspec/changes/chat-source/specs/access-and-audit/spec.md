## ADDED Requirements

### Requirement: La baja corta la conexión a Chat

El sistema DEBE (MUST) borrar la conexión a Chat y los espacios elegidos de una
persona cuando se la da de baja o se la saca del padrón.

#### Scenario: Baja de una persona conectada

- **WHEN** se da de baja a una persona que tenía Chat conectado
- **THEN** su conexión y sus espacios elegidos se borran, y ninguna lectura de
  Chat puede hacerse a su nombre

#### Scenario: Cualquier camino de baja

- **WHEN** una persona queda inactiva o eliminada por cualquier vía, incluida
  una que no pase por la aplicación
- **THEN** su conexión a Chat se borra igual

#### Scenario: Conexión residual

- **WHEN** existe una conexión cuyo dueño está inactivo o eliminado
- **THEN** el sistema no la usa para leer

### Requirement: La conexión a Chat queda auditada

El sistema DEBE (MUST) registrar quién conectó o desconectó Chat, y quién cambió
los espacios elegidos y cuáles quedaron, sin registrar el contenido de ningún
mensaje.

#### Scenario: Conectar y desconectar

- **WHEN** una persona conecta o desconecta Chat
- **THEN** queda en la auditoría quién lo hizo y cuándo

#### Scenario: Cambio de espacios

- **WHEN** una persona cambia los espacios elegidos
- **THEN** queda en la auditoría quién lo hizo y qué espacios quedaron elegidos

#### Scenario: Lectura

- **WHEN** se leen mensajes de un espacio elegido
- **THEN** la auditoría no guarda el texto de los mensajes
