# Manual de Usuario — Roadmap IT

Aplicación para planificar y hacer seguimiento de **roadmaps, proyectos, fases,
tareas y subtareas** del Área de Tecnología: avances, responsables,
fechas, riesgos, bloqueos, pedidos urgentes, hitos, indicadores, resúmenes
ejecutivos y reportes.

- **Acceso:** https://roadmap.example.com
- **Ingreso:** con tu cuenta de Google **@example.com**.

---

## Índice

1. [Primeros pasos](#1-primeros-pasos)
2. [Roles y permisos](#2-roles-y-permisos)
3. [La interfaz](#3-la-interfaz)
4. [Conceptos: la jerarquía de trabajo](#4-conceptos-la-jerarquía-de-trabajo)
5. [Dashboard](#5-dashboard)
6. [Roadmaps](#6-roadmaps)
7. [Proyectos](#7-proyectos)
8. [Tareas y subtareas](#8-tareas-y-subtareas)
9. [Vistas: Lista, Kanban, Gantt y Calendario](#9-vistas)
10. [Riesgos, Bloqueos, Pedidos urgentes, Hitos y KPIs](#10-gobernanza)
11. [Comentarios, bitácora y adjuntos](#11-colaboración)
12. [Notificaciones](#12-notificaciones)
13. [Reportes, resumen ejecutivo y exportaciones](#13-reportes-y-exportaciones)
14. [Historial de actividad](#14-historial-de-actividad)
15. [Administración de usuarios](#15-administración-de-usuarios)
16. [Indicadores visuales y reglas](#16-indicadores-visuales-y-reglas)
17. [Preguntas frecuentes](#17-preguntas-frecuentes)

---

## 1. Primeros pasos

1. Entrá a **https://roadmap.example.com**.
2. Hacé clic en **Continuar con Google** e ingresá con tu cuenta **@example.com**
   (otras cuentas no tienen acceso).
3. La primera vez ingresás como **Developer**. Un administrador puede asignarte
   otro rol y, sobre todo, ponerte en un squad: sin squad no ves trabajo.

> **Consejo:** arriba a la derecha podés cambiar entre **modo claro y oscuro** con
> el ícono de sol/luna.

---

## 2. Roles y permisos

Tenés **un** rol, y vale en toda la app. Lo que ese rol te habilita se aplica
**dentro de tu tribu**: no hay un segundo permiso por proyecto ni un líder
nombrado por squad.

| Rol | Qué puede hacer |
|---|---|
| **Administrador** | Todo, en todas las tribus: crear y eliminar roadmaps y proyectos, administrar usuarios y squads, ver todo. |
| **Technical Lead** | Conduce el trabajo **de su tribu**: crea y edita roadmaps, proyectos, fases, hitos, riesgos y KPIs; crea, edita y elimina tareas; carga la capacidad de su gente y prioriza los pedidos que le llegan. |
| **Developer** | Trabaja **en su tribu**: crea y edita tareas y subtareas, les cambia el estado, comenta, adjunta enlaces e informa bloqueos. No crea roadmaps ni proyectos, y no elimina tareas. |
| **Stakeholder** | Consulta: dashboards, avances, riesgos, reportes. **No modifica nada** del trabajo. Lo único que puede escribir es un **pedido** en el embudo de demanda. |

Dos cosas que suelen sorprender:

- **Estar en el equipo de un proyecto no te da permisos.** La lista de
  integrantes dice quién trabaja ahí —para asignarte tareas y para avisarte—, y
  nada más. Antes había un rol por proyecto; se sacó porque sólo se podía elegir
  al invitar a alguien y después no había cómo corregirlo.
- **Tu tribu es el límite, y sale de tu squad.** Si no tenés squad asignado no
  vas a ver ni poder tocar trabajo de nadie. Pedile a quien administra que te
  asigne uno.

> Si no ves un botón (por ejemplo "Nuevo proyecto"), es porque tu rol no lo
> habilita. Pedíselo a un Technical Lead de tu tribu o a un administrador.

---

## 3. La interfaz

- **Menú lateral (izquierda):** navegación por secciones, agrupadas en
  **Principal** (Dashboard, Roadmaps, Proyectos, Tareas), **Vistas** (Kanban,
  Gantt, Calendario), **Gobernanza** (Riesgos, Bloqueos, Pedidos urgentes, Hitos,
  KPIs), **Análisis** (Resumen ejecutivo, Historial, Reportes) y
  **Administración** (Squads, Configuración, Usuarios).
- **Selector de squad (arriba del menú lateral):** elegí el **squad** cuya
  información querés ver. Afecta a **todas las secciones** y se recuerda al
  navegar y al recargar la página. Al cambiar de squad se limpian los filtros de
  la sección en la que estés.

  > **No es un filtro libre: acota dentro de lo que ya podés ver.** Lo que ves lo
  > define tu **tribu**, que sale del squad al que pertenecés. El selector sólo
  > te deja elegir entre los squads de esa tribu, y no hay opción que amplíe el
  > alcance. Por eso **"Todos los squads"** muestra el agregado de tu tribu, no
  > el de toda el área — salvo que administres la instancia, en cuyo caso sí ves
  > todo.

- **Indicador de squad:** cada sección muestra, junto al título, un **chip** con
  el squad activo y su tribu (o **"Todos los squads"** cuando ves el agregado),
  para que siempre sepas de qué equipo estás viendo la información.

> **Si no ves ningún trabajo**, probablemente no tengas un **squad** asignado. De
> él sale tu tribu y, con ella, todo lo que la aplicación te muestra. Pedile a
> quien administra que te asigne uno desde **Administración → Usuarios**.
- **Encabezado (arriba):** título de la sección, buscador, **campana de
  notificaciones** 🔔, cambio de tema y tu menú de usuario (cerrar sesión).
- **Fechas:** siempre en **horario de Argentina**, con formato **DD/MM/AAAA**.

---

## 4. Conceptos: la jerarquía de trabajo

El trabajo se organiza en niveles:

```
Área de Tecnología
└── Squad  (equipo; ej. "Infraestructura IT")   ← pertenece a una o más tribus
    └── Roadmap  (ej. "Q3 2026 – Infraestructura IT")   ← 1 por trimestre
        └── Proyecto / Iniciativa  (ej. "Gobernanza IAM")
            └── Fase  (ej. "Discovery y relevamiento")   ← opcional, agrupa tareas
                └── Tarea  (ej. "Relevar aplicaciones")
                    └── Subtarea  (ej. "Identificar propietarios")   ← ilimitadas
```

Los **squads** son los equipos del área de Tecnología. Cada squad declara una o
más **tribus** (agrupación organizativa) y tiene un **líder**. Cada **roadmap
pertenece a un squad** (uno por trimestre). Usá el **selector de squad** del menú
lateral para ver la información de un squad puntual o de **todos** a la vez.

Las **fases** son opcionales: sirven para agrupar las tareas de un proyecto por
etapa (ej. "Discovery", "Diseño", "Implementación"). Un proyecto puede tener sus
tareas sin fase o repartidas en varias fases.

El **avance sube solo**: si completás subtareas, sube el % de la tarea; si avanzan
las tareas, sube el % del proyecto. El **avance del roadmap** es el promedio del
avance de sus proyectos.

---

## 5. Dashboard

Es la pantalla de inicio. Muestra el panorama general:

- **Tarjetas:** proyectos totales, en progreso, completados, en riesgo,
  bloqueados, tareas vencidas y próximas a vencer, presupuesto ejecutado.
- **Distribución** por estado y por prioridad (gráficos de barras).
- **Avance general** y **presupuesto** planificado vs. ejecutado.
- **Próximas a vencer**, **proyectos bloqueados**, **principales riesgos**,
  **próximos hitos** y **actividad reciente**.
- Botón **Informe ejecutivo** (descarga un PDF para presentar a gerencia).

---

## 6. Roadmaps

Un roadmap agrupa las iniciativas de un **squad** para un trimestre.

**Ver:** menú **Roadmaps**. Cada tarjeta muestra su **squad** (y tribu),
trimestre, estado, avance, presupuesto y cantidad de proyectos. Clic en el nombre
para ver el detalle. El listado respeta el **squad activo** del selector.

**Crear/editar (Administrador o líder del squad):**
1. Botón **Nuevo roadmap** (o el menú ⋮ → Editar en una tarjeta).
2. Completá: nombre, año, trimestre, **squad**, estado, fechas, objetivo,
   presupuesto estimado/ejecutado y observaciones.
3. **Guardar**.

> Solo puede haber **un roadmap por squad y por trimestre**.

**Eliminar:** menú ⋮ → Eliminar (pide confirmación; es eliminación lógica, se
puede recuperar desde la base si hace falta).

---

## 7. Proyectos

Cada proyecto (iniciativa) pertenece a un roadmap.

**Ver:** menú **Proyectos**. Podés **filtrar** por búsqueda, roadmap, estado,
prioridad y período de compromiso. Clic en el nombre abre el **detalle 360°**.

**Crear (Administrador):** botón **Nuevo proyecto**. El formulario tiene secciones:
- **General:** roadmap, categoría, nombre, descripción, responsable, estado,
  prioridad.
- **Planificación:** período de compromiso, y fechas de inicio/fin
  planificadas y reales.
- **Contexto de negocio:** objetivo, problema que resuelve, por qué/para qué,
  cómo, impacto, KPI y meta, criterio de éxito, SLA.
- **Presupuesto:** estimado y real, o marcar **"No aplica"** si el proyecto no
  requiere presupuesto (queda indicado como tal en vez de mostrar $0).

**Período de compromiso (Commitment period):** el trimestre en que el squad se
compromete a trabajar el proyecto, por ejemplo *Q4 2026*. Es opcional y no
depende de nada más:
- no tiene que coincidir con las fechas, porque un proyecto puede seguir hasta
  el RTS mucho después del trimestre en que se tomó;
- no es el **sprint**, que es de dos semanas y aplica a las tareas;
- no es el **roadmap**, que es el período del squad y contiene los proyectos.

Se ve en la tarjeta del proyecto y se filtra con **Commitment**, incluida la
opción *No period*.

**Editar:** Administrador o **Líder** del proyecto (menú ⋮ → Editar).

**Fases (opcional):** en el detalle, el **Líder** puede crear **fases** para
agrupar las tareas por etapa (botón **Nueva fase**). Cada fase tiene nombre,
descripción y orden; las tareas se muestran agrupadas por fase. Borrar una fase
**no borra sus tareas** (quedan "sin fase").

**Equipo:** en el detalle, sección **Equipo** → quiénes trabajan en el proyecto.
No lleva rol: es el registro de quién está, para asignar y para avisar. El
responsable principal queda incluido automáticamente.

> **Regla:** no se puede marcar un proyecto como **Completado** si tiene **tareas
> críticas abiertas**, salvo que seas Administrador.

---

## 8. Tareas y subtareas

Se gestionan dentro del **detalle del proyecto**, sección **Tareas** (árbol
expandible, agrupado por **fase** si el proyecto tiene fases).

**Crear tarea / subtarea:**
- **Nueva tarea:** botón arriba de la lista (podés elegir la fase a la que
  pertenece).
- **Subtarea:** menú ⋮ de una tarea → **Agregar subtarea** (sin límite de niveles).

**Campos:** título, descripción, fase, estado, prioridad, responsable,
colaboradores, fechas (inicio y límite), horas estimadas/usadas, **horas
semanales** de dedicación, criterios de aceptación y avance.

**Avance (%):**
- Por defecto se **calcula automáticamente** desde las subtareas.
- Si necesitás fijarlo a mano, marcá **"Avance manual"** e ingresá el valor
  (para usuarios autorizados).

**Cambiar estado rápido:** usá el selector de estado en cada fila (se guarda solo).

**Sugerencia automática:** cuando **todas las subtareas están completas**, aparece
un aviso con el botón **Completar tarea**.

> **Regla:** una tarea con prioridad **Crítica** exige **responsable y fecha
> límite** obligatorios.

**Permisos:** un Developer crea, edita y cambia el estado de las tareas de su
tribu; eliminarlas es del Technical Lead.

---

## 9. Vistas

Las mismas tareas se pueden mirar de distintas formas:

### Lista (menú Tareas)
Tabla con **filtros** (búsqueda, roadmap, proyecto, estado, prioridad,
responsable, vencidas, sin responsable), **ordenamiento** por columna (clic en el
encabezado), **paginación** y columna de **días restantes / atraso**.

### Kanban
Tablero por estado. **Arrastrá las tarjetas** entre columnas para cambiar el
estado — se **guarda automáticamente**. Solo podés mover las tareas que te
corresponden. Filtrá por roadmap/proyecto arriba.

### Gantt
Línea de tiempo con proyectos, fases, tareas e hitos, su duración, el % de avance
y una **línea de "hoy"**.

- **Jerarquía colapsable:** cada proyecto/fase/frente se despliega con el chevron
  (▸). Por defecto viene todo colapsado salvo los proyectos; usá **Expandir todo /
  Colapsar todo**. Las fases y frentes muestran una **barra resumen** que abarca el
  rango de sus tareas.
- **Color por estado:** 🟢 Completado · 🔵 En curso · 🔵 En revisión · 🟡 En riesgo ·
  🔴 Bloqueado · ⚪ Planificado · gris atenuado Cancelado. Las fases y frentes toman
  el estado **derivado de sus tareas** (si una está bloqueada, la fase se ve roja,
  etc.). Hay una **leyenda** arriba del diagrama.
- **Avisos por severidad:** un ícono ⚠️ junto al nombre indica algo fuera de lo
  normal — **rojo** = vencido o bloqueado; **ámbar** = por vencer (≤ 7 días) o en
  riesgo. Pasá el mouse para ver el detalle (ej. "Vencido hace 3 d").

*(Las fechas se editan desde cada tarea/proyecto.)*

### Calendario
Tareas e hitos ubicados por fecha. Alterná entre **Mes / Semana / Día** y navegá
con las flechas. Botón **Descargar .ics** para importar/suscribir en Google
Calendar u Outlook.

---

## 10. Gobernanza

### Riesgos (menú Riesgos)
Registrá riesgos con **probabilidad** e **impacto**; el **nivel** (Bajo/Medio/
Alto/Crítico) se **calcula solo** y se ve en vivo mientras cargás. Incluí plan de
mitigación, responsable, fecha objetivo y estado. Los riesgos **críticos** avisan
por notificación a los líderes.

### Bloqueos (menú Bloqueos)
Impedimentos que frenan el avance. Descripción, impacto, responsable, fecha de
detección y de resolución esperada, y estado. Al marcarlo **Resuelto** se registra
la fecha. Los **Developers también pueden informar bloqueos**.

### Pedidos urgentes (menú Pedidos urgentes)
Registro del **trabajo no planificado** que te solicitan por fuera del roadmap y
que puede afectar el avance de los proyectos. Sirve para dejar constancia y
**justificar desvíos en los resúmenes**. Cada pedido tiene:
- **Título** y descripción de lo solicitado.
- **Solicitado por** (persona o área) y **proyecto afectado** (opcional, o
  "General").
- **Urgencia** (Crítica/Alta/Media/Baja) y **estado** (Pendiente / En curso /
  Completado / Cancelado).
- **Impacto en el proyecto:** cómo compromete el avance.
- **Responsable**, **horas estimadas**, fecha de solicitud y fecha límite.

Lo puede cargar cualquier usuario activo. Los pedidos aparecen también en el
**Resumen ejecutivo** (ver sección 13), abiertos y ya atendidos, para explicar en
qué se fue el tiempo.

### Hitos y entregables (menú Hitos)
Puntos clave de un proyecto con fecha objetivo y estado. Dentro de cada hito
podés cargar **entregables**, marcarlos como cumplidos y adjuntar un enlace de
**evidencia**.

### KPIs (menú KPIs)
Indicadores por proyecto: valor actual, objetivo, unidad, frecuencia, responsable
y **semáforo** (🟢 dentro del objetivo · 🟡 en riesgo · 🔴 incumplido).

---

## 11. Colaboración

### Comentarios y menciones
Tanto en el **detalle del proyecto** como en la **ficha de una tarea** (solapa
**Comentarios**): escribí, **respondé** a otros y **mencioná** personas con
`@nombre` (o `@usuario`). A los mencionados les llega una notificación.

Podés mencionar a cualquiera de tu **tribu**, no sólo a los integrantes del
proyecto: el trabajo cruza proyectos. A quien no puede ver esa tarea no se le
avisa, porque avisarle de algo que no puede abrir no le sirve.

### Las solapas de una tarea
La ficha de una tarea se abre desde cualquier vista y trae seis solapas:

| Solapa | Qué hay |
|---|---|
| **Detalle** | Descripción, criterios de aceptación, fechas, horas, responsable |
| **Comentarios** | La conversación entre personas, con menciones y respuestas |
| **Bitácora** | Lo que anotó el asistente: qué decidió y por qué, con sus enlaces |
| **Actividad** | El historial de cambios: quién cambió qué y cuándo |
| **Relaciones** | De qué tarea cuelga y qué subtareas tiene |
| **Archivos** | Los enlaces asociados |

El número al lado de cada solapa dice cuánto hay adentro, para no entrar a las
seis buscando.

### Bitácora: qué es y qué no
Es el registro de lo que hizo el **asistente** cuando opera la app: el camino que
tomó, en qué se apoyó, y los enlaces a lo que produjo —un PR, un documento, un
tablero—.

Tres cosas que conviene saber:

- **Sólo la escribe el asistente**, desde el servidor MCP. No tiene formulario.
- **No se edita ni se borra.** Si el asistente anotó algo equivocado, la
  corrección es una anotación nueva que lo diga. Un registro que se puede
  corregir deja de servir para reconstruir qué pasó.
- **No avisa a nadie.** Un asistente que recorre veinte tareas llenaría la
  campana de todo el mundo. Si querés que alguien responda algo, eso va en
  **Comentarios**.

No se confunde con **Actividad**: ésa es automática y anota un renglón por cada
campo que cambia. La bitácora anota decisiones.

### Adjuntos (enlaces y evidencias)
En el detalle del proyecto, sección **Enlaces y evidencias**, y en la solapa
**Archivos** de una tarea: pegá una URL (documento, dashboard, evidencia) con un
nombre opcional.

> **Son enlaces, no archivos subidos.** La aplicación guarda la dirección, no el
> contenido: el archivo tiene que vivir en Drive, el repositorio o donde
> corresponda, y acá va el link.

---

## 12. Notificaciones

La **campana** 🔔 (arriba a la derecha) muestra un contador de no leídas y las
últimas novedades. Recibís aviso cuando:
- te **asignan** una tarea,
- te **mencionan** en un comentario,
- se registra un **bloqueo** o un **riesgo crítico** en tu proyecto.

Botón **Marcar todo como leído**; **Ver todas** abre el historial completo.

> Los avisos también pueden llegar **por email** si el administrador activa esa
> función.

---

## 13. Reportes, resumen ejecutivo y exportaciones

### Resumen ejecutivo (menú Resumen ejecutivo)
Un **tablero a nivel de proyecto**, pensado para presentar a dirección, con datos
**en vivo**:
- Tarjetas resumen (proyectos, avance promedio, completados, bloqueados, riesgos
  altos, SLA comprometidos).
- **Estado de los proyectos** (gráfico), **avance por proyecto** y **cronograma de
  planificación** con línea de "hoy".
- **Próximos vencimientos**, **proyectos bloqueados**, **SLA comprometidos** y
  **pedidos urgentes** (trabajo no planificado, abiertos y ya atendidos).
- **Descargar HTML:** genera un archivo autocontenido con los datos del momento,
  listo para **compartir con el CEO** sin que necesite iniciar sesión. También
  podés **abrirlo en una pestaña** a pantalla completa.

### Reportes (menú Reportes)
- **Informe ejecutivo (PDF):** resumen del portfolio para gerencia.
- **Listados:** Proyectos, Tareas, Riesgos, Bloqueos y KPIs en **CSV** o **Excel**.

Además, en **Proyectos** y **Tareas** hay un botón **Exportar** que baja lo que
estás viendo **respetando los filtros aplicados**.

---

## 14. Historial de actividad

Menú **Historial**: registro de auditoría de todo lo que pasa (creaciones,
cambios de estado, fechas, responsables, eliminaciones), con **quién**, **qué** y
**cuándo**. Es de **solo lectura**.

---

## 15. Administración de usuarios

Solo para **Administradores** (menú **Usuarios**):
- Ver todos los usuarios (activos e inactivos).
- Cambiar el **rol global** de cada uno.
- **Dar de baja / reactivar** cuentas — quien está dado de baja **no puede
  iniciar sesión**, desaparece de los selectores de responsable y deja de contar
  en la capacidad.
- **Invitar / pre-registrar** un usuario (botón **Invitar usuario**): cargás su
  email **@example.com**, su rol global y, opcionalmente, los proyectos y el rol
  en cada uno. No se envía email; cuando la persona ingrese con su cuenta de
  Google quedará vinculada a ese registro y **heredará el rol y los proyectos**
  ya asignados.
- **Corregir el nombre** de una persona: el lápiz al lado del nombre. Enter
  guarda, Escape cancela. El cambio queda en el historial.
- **Borrar** a alguien que ya está dado de baja (botón **Delete**, con
  confirmación): sale de la lista y de los selectores, pero lo que hizo sigue
  siendo suyo y **su email queda reservado** — no se puede usar para otra
  persona.
- **Restaurar** a alguien borrado: invitá su mismo email. En vez de crearlo, el
  diálogo te dice a quién pertenece y te ofrece **Restore**, que lo devuelve
  activo con el nombre, rol, squad y proyectos del formulario. Si el nombre
  cambia, te avisa antes: todo lo que esa persona hizo pasa a mostrarse con el
  nombre nuevo.

> No podés cambiar tu propio rol ni desactivar tu propia cuenta.

### Qué pasa cuando das de baja a alguien

Las personas no se borran: el correo queda reservado para no partir en dos su
historial. Lo que sí se resuelve es **el trabajo que tenía encima**, y se resuelve
en el momento de la baja, no después.

Si la persona tiene trabajo vigente, antes de confirmar aparece la lista y hay que
decidir cosa por cosa: **proyectos**, **roadmaps**, **pedidos** del embudo,
**bloqueos abiertos**, **KPIs** y **tareas sin terminar**. Cada una se le pasa a
otra persona o se deja **sin responsable** —que es una respuesta válida, no un
descuido—. Hay un atajo para pasarle todo a la misma persona, y abajo se ve cuánto
le está quedando a cada uno, para que repartir mal se note mientras se decide.

Sin trabajo encima no se pregunta nada y la baja se aplica directo.

Tres cosas se resuelven solas, porque no hay nada que elegir:

| | |
|---|---|
| Credenciales para asistentes | Quedan revocadas |
| Horas declaradas en sprints abiertos | Se liberan (los sprints cerrados no se tocan) |
| Membresías de proyecto | Se dan de baja |

Lo que **no** cambia de manos son sus comentarios, su bitácora y su rastro en el
historial: el trabajo se reasigna, pero quién lo hizo queda como estaba. Y
**reactivar a alguien no le devuelve nada** de lo que se reasignó: vuelve con las
manos vacías y se le asigna trabajo como a cualquiera.

Las tareas ya terminadas no entran en la lista. El corte es lo que alguien va a
tener que seguir la semana que viene, no todo lo que la persona tocó alguna vez.

### Squads (menú **Squads**, solo Administrador)

Gestión de los equipos del área de Tecnología:
- Ver todos los squads con sus **tribus**, **líder**, cantidad de roadmaps y estado.
- **Crear/editar** un squad: nombre, **tribus** (una o varias, por casillas),
  **líder** y si está **activo**. Los squads inactivos no aparecen en el selector.
- **Eliminar** un squad (no se puede si tiene roadmaps asignados).

El **líder de un squad** puede gestionar los roadmaps y proyectos de su squad
(equivale a ser líder de esos proyectos), además de lo que permita su rol global.

---

## 16. Indicadores visuales y reglas

- **Vencimientos (listas):** una tarea **vencida** (y no completada) se marca en
  **rojo**; si vence **dentro de 5 días**, en **amarillo**.
- **Gantt — color por estado:** 🟢 Completado · 🔵 En curso / En revisión ·
  🟡 En riesgo · 🔴 Bloqueado · ⚪ Planificado · gris atenuado Cancelado.
- **Gantt — avisos por severidad:** ícono ⚠️ **rojo** = vencido o bloqueado ·
  ⚠️ **ámbar** = por vencer (≤ 7 días) o en riesgo.
- **Semáforos (KPIs):** 🟢 en objetivo · 🟡 en riesgo · 🔴 incumplido.
- **Prioridades:** Crítica, Alta, Media, Baja (con colores).
- **Nivel de riesgo:** se calcula como probabilidad × impacto.
- **Confirmaciones:** eliminar siempre pide confirmación; los borrados son
  "lógicos" (recuperables).

---

## 17. Preguntas frecuentes

**No veo el botón "Nuevo…".**
Tu rol no tiene ese permiso. Los roadmaps/proyectos los crea un Administrador; las
tareas, el Líder del proyecto.

**No puedo mover una tarjeta en el Kanban.**
Solo podés mover las tareas asignadas a vos (o todas, si sos Líder/Admin).

**No me deja completar un proyecto.**
Tiene tareas **críticas** sin cerrar. Cerralas primero, o pedile a un
Administrador que lo fuerce.

**Las fechas se ven distinto.**
Todo está en **horario de Argentina** y formato **DD/MM/AAAA**.

**No me llegan emails.**
La función de email es opcional y debe activarla un administrador; las
**notificaciones dentro de la app (campana)** funcionan siempre.

**Me desloguearon / no puedo entrar.**
Puede que tu cuenta esté **inactiva**. Contactá a un Administrador.

**¿Cómo le muestro un resumen a la dirección / al CEO?**
Entrá a **Resumen ejecutivo** y usá **Descargar HTML**: es un archivo
autocontenido con los datos del momento que se abre en cualquier navegador, sin
necesidad de iniciar sesión.

**¿Dónde registro un pedido urgente que me llegó por fuera del plan?**
En **Pedidos urgentes**. Indicá el proyecto afectado y el impacto; queda visible
en el Resumen ejecutivo para justificar desvíos.

---

*Roadmap IT · Área de Tecnología. Manual actualizado: 08/2026.*
