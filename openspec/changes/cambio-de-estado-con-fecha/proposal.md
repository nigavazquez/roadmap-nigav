## Why

Las fechas reales sólo se pueden sellar en el momento en que el trabajo ocurre,
porque el cambio de estado las escribe con el reloj. Eso alcanza mientras la
tarea nace y muere dentro de Roadmap IT, y deja de alcanzar cuando el trabajo viene de
afuera: la tribu Product gestionó su proceso NPI durante meses en una planilla,
y sus 27 proyectos llegan con etapas cerradas en agosto y septiembre que nadie
puede registrar hoy. Cargarlas con la fecha de hoy sería peor que no cargarlas —
todas las etapas del semestre pasado aparecerían cerradas el mismo día, y el
desvío, que es lo único que este sistema viene a medir, daría cero.

## What Changes

- El cambio de estado de una tarea acepta, opcionalmente, **el día en que ese
  cambio realmente ocurrió**. Sin ese dato, el comportamiento es el de hoy: se
  sella con el momento del registro.
- La regla de dominio no cambia: **la fecha real la sigue sellando el cambio de
  estado**, y sigue sin ser un campo editable. Lo que se cae es el supuesto de
  que el hecho y su registro pasan el mismo día.
- El día declarado se valida contra lo que ya se sabe de la tarea: no puede
  caer en el futuro, ni antes del inicio real cuando se está cerrando una tarea
  ya arrancada.
- La auditoría distingue **cuándo ocurrió el hecho** de **cuándo se registró**.
  Una carga tardía y una corrección dejan rastros distintos, y quien mire la
  tarea puede saber cuál de las dos fue.
- El asistente puede registrar por MCP un hecho pasado, que es la mitad del
  trabajo diario de una tribu que no vive dentro de la aplicación.

No hay cambios que rompan nada: el parámetro es opcional y su ausencia deja el
comportamiento actual intacto.

## Capabilities

### New Capabilities

Ninguna. El cambio ajusta reglas de capacidades que ya existen.

### Modified Capabilities

- `task-management`: el requisito «Las fechas reales las sella el cambio de
  estado» pasa a admitir que el momento del hecho se declare, con sus
  condiciones de validez, sin volver editables las fechas reales.
- `task-collaboration`: el historial de la tarea registra el día del hecho
  además del día del registro, para que una carga tardía se lea como tal.
- `mcp-server`: la herramienta que mueve el estado de una tarea acepta el día
  del hecho, y lo rechaza con un motivo entendible cuando no es válido.

## Impact

- **Dominio**: el servicio de tareas que sella inicio y fin reales, y el cálculo
  de horas utilizadas que se deriva de ellos.
- **MCP**: la herramienta de cambio de estado y su esquema de entrada.
- **Aplicación**: el tablero y el panel de la tarea siguen sellando con el
  reloj; el campo nuevo no aparece en el formulario, porque una fecha real
  tipeada a mano es justamente lo que no queremos.
- **Auditoría**: la entrada que deja el cambio de estado.
- **Migración del NPI**: es lo que destraba cargar las fechas reales de los 27
  proyectos de Product ya instanciados, y lo que permite que el plugin de
  integridad de esa tribu repare lo que hoy sólo puede informar.
