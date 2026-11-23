# Access and Audit Specification

## Purpose

Define quién entra, qué puede hacer una vez adentro, y qué rastro deja lo que
hace. Incluye el aislamiento de los datos en la base y el borrado lógico, porque
un permiso que se puede saltear por otra vía no es un permiso.
## Requirements
### Requirement: Ingreso restringido al dominio corporativo

El sistema DEBE (MUST) permitir el ingreso únicamente con cuentas del dominio de
la organización.

#### Scenario: Cuenta ajena

- **WHEN** alguien intenta ingresar con una cuenta de otro dominio
- **THEN** el sistema rechaza el ingreso

#### Scenario: Persona importada que se estrena

- **WHEN** una persona creada por un importador —sin cuenta— ingresa por primera
  vez con su cuenta corporativa
- **THEN** el sistema vincula ambas identidades por email y hereda sus asignaciones
- **AND** deja de tratarla como una persona sin cuenta: pasa a poder ser
  mencionada, operar el servidor MCP y recibir una credencial

#### Scenario: Persona que entró pero sigue marcada como que no

- **WHEN** una persona que ya tiene su cuenta vinculada vuelve a ingresar y el
  sistema todavía la tiene marcada como que nunca ingresó
- **THEN** el sistema corrige la marca en ese ingreso y deja la corrección
  registrada en la auditoría

### Requirement: Haber ingresado es una sola condición

El sistema DEBE (MUST) tratar "no ingresó todavía" como **una sola** condición,
sin importar por qué vía se creó la persona: un importador, una invitación de un
administrador o el propio ingreso.

Una persona que no ingresó NO DEBE (MUST NOT) recibir una credencial del
servidor MCP, ni operarlo, ni ser mencionable. Sí DEBE (MUST) poder ser
representada y asignada, que es para lo que se la pre-carga.

#### Scenario: Persona pre-cargada por un administrador

- **WHEN** un administrador pre-carga a una persona con su rol y sus proyectos
- **THEN** el sistema la trata igual que a una importada: asignable, pero sin
  credencial del servidor MCP hasta que ingrese

#### Scenario: El registro dice que no entró, pero hay un ingreso

- **WHEN** el registro de una persona quedó viejo y dice que nunca ingresó, pero
  consta que sí lo hizo
- **THEN** el sistema se guía por el ingreso que consta y no le niega nada, sin
  esperar a que el registro se corrija

#### Scenario: Persona sembrada en el arranque de un entorno

- **WHEN** un entorno se siembra con sus administradores iniciales
- **THEN** el sistema los habilita a operar sin exigirles un ingreso previo,
  porque son el arranque del entorno y en un entorno de desarrollo no hay con
  qué ingresar

### Requirement: Permisos por rol global

El sistema DEBE (MUST) resolver cada acción con **un solo eje**: el rol global de
la persona, acotado por su alcance.

Los roles globales son **Administrador**, **Technical Lead**, **Developer** y
**Stakeholder**.

- El **Administrador** puede todo y no tiene techo de alcance.
- El **Technical Lead** conduce el trabajo de su tribu: crea y modifica roadmaps,
  proyectos, fases, hitos y tareas, carga la capacidad de su gente y prioriza los
  pedidos que le llegan.
- El **Developer** arma y ejecuta el trabajo de su tribu: crea, modifica y borra
  proyectos, fases, tareas y subtareas, les cambia el estado, comenta y adjunta.
  NO DEBE (MUST NOT) crear ni modificar roadmaps, ni administrar los integrantes
  de un proyecto, los hitos, los riesgos, los KPIs o la capacidad.
- El **Stakeholder** consulta y NO DEBE (MUST NOT) modificar el trabajo: ni
  tareas, ni proyectos, ni prioridades.

La pertenencia a un proyecto NO DEBE (MUST NOT) otorgar ni quitar permisos.
Registra quién trabaja en qué —para asignar y para avisar—, y nada más.

#### Scenario: Acción sin permiso

- **WHEN** alguien intenta una acción que su rol no habilita
- **THEN** el sistema la rechaza antes de tocar la base

#### Scenario: La autorización no depende de la sesión

- **WHEN** un proceso sin sesión —un script o el servidor MCP— necesita autorizar
- **THEN** usa las mismas reglas que la aplicación, con la persona resuelta contra
  la base

#### Scenario: El Stakeholder mira y no toca

- **WHEN** un Stakeholder intenta modificar una tarea, un proyecto o una prioridad
- **THEN** el sistema lo rechaza

#### Scenario: Pedir no es modificar

- **WHEN** un Stakeholder da de alta un pedido en el embudo de demanda
- **THEN** el sistema lo permite, porque un pedido es una solicitud para que otro
  la priorice y no una modificación del plan
- **AND** es la única escritura que ese rol conserva

#### Scenario: El Technical Lead abre el contenedor de su trabajo

- **WHEN** un Technical Lead crea un roadmap o un proyecto dentro de su tribu
- **THEN** el sistema lo permite, sin pedir intervención de la administración

#### Scenario: El Developer no crea roadmaps

- **WHEN** un Developer intenta crear un roadmap
- **THEN** el sistema lo rechaza, aunque sea la tribu donde trabaja

#### Scenario: El Developer abre y cierra el trabajo de su tribu

- **WHEN** un Developer crea, modifica o borra un proyecto, una fase, una tarea o
  una subtarea de su tribu
- **THEN** el sistema lo permite, y la auditoría registra quién lo hizo
- **AND** lo borrado queda con borrado lógico, igual que cuando borra un Technical
  Lead

#### Scenario: El alta de un proyecto respeta el techo

- **WHEN** alguien con techo de alcance crea un proyecto en un roadmap de otra
  tribu
- **THEN** el sistema lo rechaza como si el roadmap no existiera

#### Scenario: Lo que se ve es lo que se puede

- **WHEN** un Developer abre un proyecto de su tribu
- **THEN** la aplicación le ofrece crear, editar y borrar el proyecto, sus fases,
  tareas y subtareas, y no le ofrece administrar sus integrantes

#### Scenario: El Developer trabaja sobre tareas que no abrió

- **WHEN** un Developer modifica una tarea de su tribu que no es suya
- **THEN** el sistema lo permite, y la auditoría registra quién la cambió

#### Scenario: La pertenencia al proyecto no mueve la aguja

- **WHEN** dos personas del mismo rol intentan la misma acción sobre el mismo
  proyecto, y sólo una figura como integrante
- **THEN** el sistema responde lo mismo a las dos

#### Scenario: Quién conduce un squad

- **WHEN** se pregunta quién conduce un squad
- **THEN** la respuesta son sus integrantes con rol Technical Lead, que pueden ser
  ninguno o varios, y no un responsable único declarado aparte

### Requirement: El catálogo de plantillas lo define quien conduce la tribu

El sistema DEBE (MUST) permitir dar de alta, modificar y retirar plantillas al
**Technical Lead** dentro del alcance de su tribu y al **Administrador** sobre
cualquiera, y NO DEBE (MUST NOT) permitírselo al **Developer** ni al
**Stakeholder**.

No hace falta un permiso nuevo: el Technical Lead ya conduce los roadmaps, los
proyectos, las fases y las tareas de su tribu, y su límite ya es la tribu. Definir
el proceso del que salen esos proyectos es lo mismo que hace, un paso antes.

El Administrador queda por encima del recorte porque es el rol que prepara el
sistema: quien siembra el primer catálogo de una tribu normalmente no pertenece a
ella, y sin esta excepción la primera plantilla no se podría crear.

#### Scenario: El Technical Lead define el proceso de su tribu

- **WHEN** un Technical Lead da de alta, modifica o retira una plantilla de su tribu
- **THEN** el sistema lo permite

#### Scenario: El Technical Lead fuera de su tribu

- **WHEN** un Technical Lead intenta editar una plantilla de otra tribu
- **THEN** recibe la misma respuesta que al leer algo de otra tribu

#### Scenario: El Administrador edita cualquier catálogo

- **WHEN** un Administrador edita una plantilla de cualquier tribu
- **THEN** el sistema lo permite
- **AND** vale también si el Administrador no tiene tribu asignada

#### Scenario: El Developer usa el proceso pero no lo define

- **WHEN** un Developer intenta modificar una plantilla de su propia tribu
- **THEN** el sistema lo rechaza
- **AND** puede igualmente crear proyectos a partir de ella

#### Scenario: El Stakeholder mira y no toca

- **WHEN** un Stakeholder intenta modificar una plantilla
- **THEN** el sistema lo rechaza, como con cualquier otra escritura

### Requirement: Aislamiento en la base

El sistema DEBE (MUST) tener Row Level Security habilitada en todas las tablas, de
modo que cualquier rol distinto del de la aplicación empiece en denegar-todo.

El aislamiento entre tribus lo aplica la aplicación —ver "Cada persona ve el
trabajo de su tribu"—, no la base: el rol con el que conecta la aplicación tiene
BYPASSRLS y no hay políticas escritas. Decía lo contrario y no era cierto; una
spec que da por cubierto un control que no existe es peor que no tenerla, porque
la revisión se saltea justo lo que hay que mirar a mano. Si algún día el
aislamiento tiene que dejar de depender del código, hace falta un rol sin
BYPASSRLS y políticas de verdad, y eso es un cambio con su propia propuesta.

#### Scenario: Tabla nueva

- **WHEN** una migración crea una tabla
- **THEN** la misma migración habilita RLS sobre ella

#### Scenario: Otro rol llega a la base

- **WHEN** un rol que no es el de la aplicación consulta cualquier tabla
- **THEN** no obtiene filas, porque no hay política que se las conceda

### Requirement: Borrado lógico

El sistema DEBE (MUST) marcar los registros como eliminados en vez de borrarlos, y
excluirlos de las lecturas.

#### Scenario: Eliminar

- **WHEN** se elimina un registro con soporte de borrado lógico
- **THEN** queda marcado con su fecha de eliminación y deja de aparecer

#### Scenario: Relaciones anidadas

- **WHEN** una consulta trae relaciones a-muchos
- **THEN** los registros eliminados tampoco aparecen dentro de esas relaciones ni
  en sus conteos

### Requirement: Trazabilidad de los cambios

El sistema DEBE (MUST) registrar en un historial quién cambió qué, con el valor
anterior y el nuevo, para los campos que importan.

#### Scenario: Cambio de estado

- **WHEN** una tarea cambia de estado
- **THEN** queda una entrada de auditoría con el actor y ambos valores

#### Scenario: Escritura desde afuera de la interfaz

- **WHEN** una tarea se modifica desde el servidor MCP
- **THEN** la auditoría queda a nombre de la persona que opera ese servidor

### Requirement: El squad de una persona se decide y se mantiene

El sistema DEBE (MUST) permitir indicar a qué squad pertenece una persona cuando
se la invita, cambiarlo después, y mostrarlo en el listado de personas. El squad
DEBE (MUST) elegirse del padrón de squads activos, no escribirse como texto.

El squad es la **única** declaración de pertenencia de una persona. De él sale
todo lo demás: con quién trabaja —la capacidad y los selectores de responsable— y
qué ve, porque su tribu se deriva del squad y no se declara aparte. El sistema NO
DEBE (MUST NOT) pedir la tribu por separado: sólo hay una respuesta correcta dado
el squad, y ofrecer dos campos es ofrecer la posibilidad de contradecirlos.

#### Scenario: Al invitar

- **WHEN** se invita a una persona
- **THEN** se indica su squad, y no se le pide la tribu por separado

#### Scenario: Del padrón

- **WHEN** se indica un squad
- **THEN** se elige entre los squads activos, y un squad que no existe se rechaza

#### Scenario: Cambiarlo después

- **WHEN** alguien pasa a otro equipo
- **THEN** su squad se puede actualizar sin dar de baja ni recrear a la persona
- **AND** lo que ve cambia con eso, porque su tribu sale del squad nuevo

#### Scenario: A la vista quién no tiene

- **WHEN** se consulta el listado de personas
- **THEN** se ve el squad de cada una, y se distingue a las que no tienen ninguno

#### Scenario: La tribu se deriva

- **WHEN** se necesita saber la tribu de una persona
- **THEN** se resuelve desde las tribus que declara su squad, no desde un campo
  propio

#### Scenario: Un squad que atiende varias tribus

- **WHEN** el squad de una persona declara más de una tribu
- **THEN** ve el trabajo de todas ellas, porque la unidad de visibilidad sigue
  siendo la tribu

### Requirement: La pertenencia al squad queda auditada

El sistema DEBE (MUST) registrar todo cambio del squad de una persona con el
valor anterior y el nuevo, incluidos los cambios hechos por un proceso masivo.

#### Scenario: Cambio desde administración

- **WHEN** se cambia el squad de una persona desde la interfaz
- **THEN** queda una entrada de auditoría con el actor y ambos valores

#### Scenario: Asignación masiva

- **WHEN** un proceso de carga asigna squads a varias personas a la vez
- **THEN** cada asignación deja su propia entrada de auditoría, sin actor
  humano, para que el origen del dato sea distinguible de una decisión de alguien

### Requirement: Los cambios del catálogo quedan auditados

El sistema DEBE (MUST) registrar el alta, la modificación y el retiro de una
plantilla con el actor y el valor anterior y el nuevo, incluidos los cambios
hechos por un proceso masivo.

Una plantilla decide la forma de todos los proyectos que nazcan después; quién la
cambió y qué cambió tiene que poder reconstruirse.

#### Scenario: Modificación desde la interfaz

- **WHEN** se modifica una plantilla desde la administración del catálogo
- **THEN** queda una entrada de auditoría con el actor y ambos valores

#### Scenario: Alta y retiro

- **WHEN** se da de alta o se retira una plantilla
- **THEN** queda una entrada de auditoría con el actor y la plantilla afectada

#### Scenario: Cambio desde el asistente

- **WHEN** el cambio llega desde el servidor MCP
- **THEN** queda auditado igual, con la identidad que declaró el asistente

### Requirement: Cada persona ve el trabajo de su tribu

El sistema DEBE (MUST) limitar lo que una persona ve a los roadmaps de su tribu y
a todo lo que cuelga de ellos, y NO DEBE (MUST NOT) permitir que amplíe ese límite
desde la interfaz.

La tribu se **deriva del squad** de la persona, y no se declara aparte.

#### Scenario: Trabajo de la tribu

- **WHEN** una persona con squad consulta cualquier vista del trabajo
- **THEN** ve los roadmaps de todos los squads que comparten la tribu del suyo, y
  lo que cuelga de ellos

#### Scenario: Varios squads, una tribu

- **WHEN** dos squads distintos comparten la tribu del squad de la persona
- **THEN** ve el trabajo de los dos, porque la unidad de visibilidad es la tribu y
  no el squad

#### Scenario: Trabajo ajeno

- **WHEN** una persona consulta cualquier vista
- **THEN** no aparece el trabajo de roadmaps de otras tribus

#### Scenario: El selector no amplía

- **WHEN** una persona elige en el selector de alcance
- **THEN** sólo puede elegir dentro de lo que ya puede ver, y no hay opción que lo
  amplíe

#### Scenario: Sin squad

- **WHEN** una persona no tiene squad asignado
- **THEN** no ve trabajo, porque no hay tribu de la cual derivar su alcance

#### Scenario: Vale en todas las superficies

- **WHEN** la misma persona consulta desde la aplicación o desde el servidor MCP
- **THEN** el límite es el mismo

### Requirement: Sin pertenencia no se ve trabajo

El sistema DEBE (MUST) mostrar trabajo únicamente a quien pertenece a un squad, y
NO DEBE (MUST NOT) interpretar la ausencia de squad como permiso para ver todo.

La vista de toda el área DEBE (MUST) salir del rol de administración, que es una
decisión que alguien toma, y no de un campo sin completar.

#### Scenario: Persona sin squad

- **WHEN** alguien sin squad asignado entra a cualquier vista del trabajo
- **THEN** no ve trabajo, y la pantalla explica que le falta un squad en vez de
  mostrar un listado vacío

#### Scenario: La administración sí ve todo

- **WHEN** quien consulta tiene el rol de administración
- **THEN** ve el trabajo de todas las tribus, tenga o no squad

#### Scenario: El permiso no se otorga por omisión

- **WHEN** se da de alta a una persona sin indicar su squad
- **THEN** empieza sin ver trabajo, en vez de empezar viéndolo todo

### Requirement: El alcance limita también lo que se escribe

El sistema DEBE (MUST) aplicar el mismo alcance a las escrituras que a las
lecturas: sobre el trabajo que una persona no puede ver, tampoco puede escribir.

El rol global define **qué** puede hacer una persona; el alcance define **hasta
dónde**. Conducir la tribu propia no habilita a tocar otra: un Technical Lead
manda en su tribu y afuera no es nadie. Quien no tiene squad no tiene alcance, y
por lo tanto no escribe.

Crear también es escribir. Un roadmap o un proyecto que se va a crear DEBE (MUST)
declarar dónde va —el squad del roadmap, el roadmap del proyecto— para que el
techo se pueda evaluar antes de crearlo.

#### Scenario: Escribir fuera del alcance

- **WHEN** alguien intenta modificar trabajo de una tribu que no es la suya
- **THEN** el sistema lo rechaza

#### Scenario: Leer y escribir contestan lo mismo

- **WHEN** alguien pide el detalle de una tarea fuera de su alcance y luego
  intenta modificarla
- **THEN** las dos operaciones fallan, en vez de que una la esconda y la otra la
  deje pasar

#### Scenario: El techo no se olvida al agregar una operación

- **WHEN** se agrega una operación de escritura
- **THEN** hereda el límite de alcance sin tener que declararlo, porque se aplica
  donde se resuelve la autorización y no en cada operación

#### Scenario: Crear en una tribu ajena

- **WHEN** un Technical Lead intenta crear un proyecto dentro de un roadmap de
  otra tribu, o un roadmap en un squad de otra tribu
- **THEN** el sistema lo rechaza, con la misma respuesta que da al leer algo fuera
  de su alcance

#### Scenario: Conducir sin squad

- **WHEN** un Technical Lead sin squad asignado intenta cualquier escritura
- **THEN** el sistema la rechaza, porque sin pertenencia no hay alcance

### Requirement: La baja corta la conexión a Gmail

El sistema DEBE (MUST) borrar la conexión a Gmail de una persona cuando se la da
de baja o se la saca del padrón, por cualquier camino, y NO DEBE (MUST NOT) usar
una conexión cuyo dueño esté inactivo o eliminado.

#### Scenario: Cualquier camino de baja

- **WHEN** una persona queda inactiva o eliminada por cualquier vía, incluida
  una que no pase por la aplicación
- **THEN** su conexión a Gmail se borra

#### Scenario: Conexión residual

- **WHEN** existe una conexión cuyo dueño está inactivo o eliminado
- **THEN** el sistema no la usa para leer ni para crear borradores

### Requirement: Gmail queda auditado sin su contenido

El sistema DEBE (MUST) registrar quién conectó o desconectó Gmail y cada
borrador creado a su nombre, con sus destinatarios, sin registrar el asunto, el
cuerpo ni el texto de ningún correo.

#### Scenario: Borrador creado

- **WHEN** se crea un borrador a nombre de una persona
- **THEN** queda en la auditoría quién, cuándo, si es respuesta y a quiénes va

### Requirement: Cada persona gestiona sus propias credenciales MCP

El sistema DEBE (MUST) permitir que una persona con rol Developer, Technical
Lead o Administrador cree, vea y revoque sus propias credenciales del servidor
MCP, sin intervención de un administrador.

Desde esa gestión, el sistema NO DEBE (MUST NOT) permitir crear ni revocar
credenciales de otra persona. Además, NO DEBE (MUST NOT) permitir que una
persona se emita una credencial cuando ya tiene cinco activas, sin importar
quién las emitió.

La gestión de las credenciales de todos sigue siendo del administrador.

#### Scenario: Crear la propia

- **WHEN** una persona con rol Developer crea una credencial con un nombre
- **THEN** la credencial queda a su nombre, el valor se muestra una sola vez y
  queda en la auditoría

#### Scenario: Revocar la propia

- **WHEN** una persona revoca una de sus credenciales
- **THEN** la credencial deja de validar y queda en la auditoría

#### Scenario: Credencial ajena

- **WHEN** una persona intenta revocar, desde su gestión, una credencial de otra
- **THEN** el sistema responde que no existe y no la toca

#### Scenario: Tope

- **WHEN** una persona con cinco credenciales activas, propias o emitidas por
  un administrador, intenta crear otra
- **THEN** el sistema lo rechaza y le indica que revoque una que no use

#### Scenario: Stakeholder

- **WHEN** una persona con rol Stakeholder intenta crear su credencial
- **THEN** el sistema lo rechaza por falta de permiso

