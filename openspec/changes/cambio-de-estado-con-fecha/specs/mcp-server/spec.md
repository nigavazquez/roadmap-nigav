## ADDED Requirements

### Requirement: El asistente registra un cambio de estado que ya ocurrió

La herramienta que mueve el estado de una tarea DEBE (MUST) aceptar, de forma
opcional, el día en que ese cambio realmente ocurrió, para que el asistente
pueda registrar trabajo que la tribu hizo fuera de la aplicación sin que quede
fechado el día de la carga.

El día se indica como fecha sin hora. Las condiciones de validez son las del
dominio, de modo que valen igual desde el servidor MCP que desde la aplicación,
y cuando no se cumplen el servidor responde con un motivo que dice qué corregir.

#### Scenario: Sellar una etapa cerrada semanas atrás

- **WHEN** el asistente completa una tarea declarando el día en que se cerró
- **THEN** la tarea queda completada con el fin real en ese día, y no en el de
  la carga

#### Scenario: Sin el día, nada cambia

- **WHEN** el asistente cambia el estado de una tarea sin declarar ningún día
- **THEN** el sello ocurre con el momento del registro, como hasta ahora

#### Scenario: Un día inválido se explica

- **WHEN** el asistente declara un día futuro, o anterior al inicio real de la
  tarea que está cerrando
- **THEN** el servidor rechaza la operación diciendo cuál de las dos condiciones
  no se cumple, y la tarea queda como estaba

#### Scenario: Queda auditado a nombre de quien opera

- **WHEN** el asistente registra un cambio de estado con día declarado
- **THEN** la auditoría lo atribuye a la persona que opera el servidor, y
  conserva tanto el día del hecho como el del registro
