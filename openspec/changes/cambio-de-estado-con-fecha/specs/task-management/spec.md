## MODIFIED Requirements

### Requirement: Las fechas reales las sella el cambio de estado

El sistema DEBE (MUST) registrar cuatro fechas por tarea: inicio y fin
planificados, que se cargan a mano, e inicio y fin reales, que escribe el
dominio al cambiar de estado y no son editables.

Quien registra el cambio PUEDE (MAY) declarar el día en que ese cambio realmente
ocurrió, para que un hecho pasado se pueda registrar sin quedar fechado el día
en que se lo carga. Sin esa declaración, el sistema sella con el momento del
registro.

#### Scenario: Arranque real

- **WHEN** una tarea pasa a EN PROGRESO y no tiene inicio real
- **THEN** el sistema sella el inicio real con el momento del cambio

#### Scenario: Un reinicio no reescribe el arranque

- **WHEN** una tarea vuelve de EN PROGRESO a otro estado y luego regresa
- **THEN** el inicio real conserva la fecha del primer arranque

#### Scenario: Cierre real y horas utilizadas

- **WHEN** una tarea pasa a COMPLETADA
- **THEN** el sistema sella el fin real, lleva el avance a 100 y deriva las
  horas utilizadas de los días hábiles transcurridos

#### Scenario: Reabrir borra el cierre

- **WHEN** una tarea completada vuelve a un estado abierto
- **THEN** el fin real queda vacío, porque la tarea no terminó

#### Scenario: Arranque ocurrido en el pasado

- **WHEN** una tarea sin inicio real pasa a EN PROGRESO declarando un día
  anterior al de hoy
- **THEN** el sistema sella el inicio real con el día declarado

#### Scenario: Cierre ocurrido en el pasado

- **WHEN** una tarea pasa a COMPLETADA declarando un día anterior al de hoy
- **THEN** el sistema sella el fin real con el día declarado y deriva las horas
  utilizadas del tramo entre el inicio real y ese día

#### Scenario: Un hecho no puede estar en el futuro

- **WHEN** se declara un día posterior al de hoy
- **THEN** el sistema rechaza el cambio y no toca ninguna fecha

#### Scenario: Una tarea no termina antes de empezar

- **WHEN** se cierra una tarea que ya tiene inicio real declarando un día
  anterior a ese inicio
- **THEN** el sistema rechaza el cambio y no toca ninguna fecha

#### Scenario: Las fechas reales siguen sin cargarse a mano

- **WHEN** alguien edita una tarea
- **THEN** el formulario muestra el inicio y el fin reales sin permitir
  cambiarlos, porque sólo los escribe el cambio de estado
