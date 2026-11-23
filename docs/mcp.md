# Servidor MCP de Roadmap IT

Deja que Claude opere la app: leer el tablero, la capacidad y el detalle de una
tarea, y también crear, editar, mover de estado, bloquear y tildar criterios.

## Cómo se conecta

```bash
ROADMAP_MCP_USER=vos@example.com npm run mcp
```

En Claude Code, `.mcp.json` (o `claude mcp add`):

```json
{
  "mcpServers": {
    "roadmap-it": {
      "command": "npm",
      "args": ["run", "--silent", "mcp"],
      "cwd": "/ruta/a/roadmap-it-v2",
      "env": {
        "ROADMAP_MCP_USER": "vos@example.com",
        "ROADMAP_MCP_SQUAD": "Platform"
      }
    }
  }
}
```

| Variable | Qué hace |
|---|---|
| `ROADMAP_MCP_USER` | **Obligatoria.** Email de quien opera: a su nombre queda todo lo que se escriba. |
| `ROADMAP_MCP_SQUAD` | Acota a un squad (nombre o id) **dentro de lo que la tribu de la persona ya permite**. No puede ampliar: si nombra un squad de otra tribu, el servidor falla al arrancar. Sin esto, el alcance es la tribu entera; sin tribu, se ve todo. |
| `ROADMAP_MCP_EMAILS` | `true` para que las notificaciones salgan por mail. Por defecto **no salen**. |

Además necesita el `.env` del proyecto: el servidor se conecta a la misma base
que la app.

**Este modo es sólo para desarrollo.** La pantalla de administración documenta
únicamente el acceso por red, que es el que usa el equipo: sin copia del
proyecto, sin instalar nada y sin credenciales de base en la máquina de nadie.
Pedirle a alguien que clone el repositorio para consultar el estado de unas
tareas es desproporcionado, y además le daría acceso a cosas que su rol no
contempla.

## Quién emite las credenciales

Para el acceso por red hace falta una credencial, y quién la emite cambió:

- **Developer, Technical Lead y Admin** crean, ven y revocan las suyas en
  **Settings → MCP access**, hasta cinco activas (una por máquina o cliente).
  Cuentan todas las de la persona, también las que le emitió un administrador.
- **El administrador** sigue viendo y gestionando las de todos en
  **Admin → MCP server**, incluida la del Stakeholder, que no se la emite solo.

Antes las emitía sólo un administrador. La credencial no da permisos propios:
hereda los del rol de quien la usa. Que la emitiera un tercero no protegía
nada que el rol no protegiera ya, y sólo sumaba la espera de pedirla de
nuevo con cada máquina. Ver la capacidad `access-and-audit`.

## Por qué pasa por los services y no por la base

Es la decisión que sostiene todo lo demás. El servidor llama a `src/modules/*`,
así que hereda las reglas que ya están escritas y probadas:

- toda tarea de primer nivel necesita fase;
- una subtarea es el último nivel y no hay más de 8 por tarea;
- el sprint sale de la fecha fin salvo que alguien lo fije a mano;
- pasar a **en progreso** sella el inicio real y **completar** sella el fin y
  deriva las horas usadas;
- bloquear exige motivo, y salir de bloqueado cierra el bloqueo;
- cada escritura deja fila en `ActivityLog` con el actor.

Un servidor que hablara SQL directo podría crear en dos líneas exactamente los
datos que la app impide, y encima sin auditoría. El costo de esta decisión es
que el proceso necesita las credenciales de base y el `server-only` mapeado en
`tsconfig.json` para poder importar módulos de servidor fuera de Next.

## Identidad y permisos

No hay sesión ni cookie: la persona se declara por env y se resuelve **contra la
base en cada llamada**, así un cambio de rol o una baja tienen efecto sin
reiniciar. Se rechazan los inactivos y los *placeholder* del import de ADO, que
son identidades que todavía nadie reclamó.

Los permisos son los mismos de la app (`assertCan`), no una versión relajada.
Para que eso fuera posible sin arrastrar Auth.js, la autorización se separó de
la sesión: `src/lib/rbac/authorize.ts` responde *qué puede hacer* alguien ya
identificado y `session.ts` responde *quién está identificado*. `session.ts`
re-exporta todo, así que los imports existentes no cambian.

## Los mails están apagados por defecto

Crear o asignar una tarea notifica, y notificar manda mail si `RESEND_API_KEY`
está seteado. Un agente iterando sobre veinte tareas inundaría las casillas del
equipo, así que acá el default es al revés que en la app: el servidor borra la
API key de su propio proceso salvo que `ROADMAP_MCP_EMAILS=true`. Las
notificaciones in-app se siguen creando; lo que se apaga es el correo.

## Límite de volumen y cómo medirlo

El servidor por red acepta 240 peticiones por minuto por identidad
(`mcp/rate-limit.ts`). Era 120; se duplicó en la fase de prueba para no frenar
el uso automatizado, y el número definitivo sale de la medición de abajo. Se cambia sin desplegar con `ROADMAP_MCP_RATE_MAX` y
`ROADMAP_MCP_RATE_WINDOW_MS` en el `.env` de la instancia y un restart de `app`.
Cuenta peticiones HTTP, no tools: `initialize` y `tools/list` también gastan.

Para decidir el número con datos, `mcp/usage.ts` escribe una línea por minuto y
por persona cuando ese minuto pasó un cuarto del límite o tuvo algún rechazo:

```
[mcp:volumen] lu@example.com minuto=2026-10-23T14:27:00.000Z permitidas=240 rechazadas=7 limite=240 herramientas=get_task:227,list_tasks:20
```

```bash
ssh ubuntu@$IP 'cd /opt/roadmap-it && docker compose logs app --since 72h | grep mcp:volumen'
```

Cómo leerla: `rechazadas` dice cuánto faltó; `herramientas` dice si el volumen
es necesario o es un asistente leyendo tarea por tarea lo que una lista resuelve
en una llamada. El último minuto de una corrida aparece recién con la siguiente
llamada de esa persona.

## Tools

| Tool | |
|---|---|
| `whoami` | Con qué identidad se escribe y qué alcance tienen las lecturas |
| `list_roadmaps` · `get_roadmap` | Los roadmaps y su período; el nivel de arriba de todo |
| `list_projects` · `get_project` | Proyectos, y fases con horas y conteos; `list_projects` filtra por período de compromiso (`2026-Q4` o `none`) |
| `list_tasks` · `get_task` | Los filtros del listado; detalle con criterios y bloqueo |
| `board` | El Kanban por columnas; sin sprint arranca en el que está en curso |
| `capacity` · `list_sprints` | Demanda vs. disponible por persona, y backlog |
| `list_process_templates` | Los procesos de tus tribus: de qué fases y etapas se arma un proyecto |
| `create_project` · `create_phase` | El contenedor: sin esto no hay dónde colgar una tarea |
| `update_project` · `update_roadmap` · `update_phase` | Corregir el plan: fechas, estado, responsable, período de compromiso (`commitPeriod: "2026-Q4"`, `null` lo borra). Lo que no se manda queda como está |
| `move_phase` | Corrige una fase que quedó en el proyecto equivocado; se lleva sus tareas |
| `create_task` · `update_task` | Alta y edición; `update_task` sólo toca lo que se manda |
| `set_task_status` | Como arrastrar en el Kanban |
| `block_task` | Bloquea con motivo obligatorio |
| `set_acceptance_criterion` | Tilda un criterio por índice |
| `log_task_note` | La bitácora del agente: qué camino tomó, con qué se apoyó y qué produjo |
| `list_wishlist_rounds` · `list_wishlist` | El embudo previo a planificar: qué rondas hay abiertas y qué pidió cada tribu |
| `capture_wishlist_item` | Registra un pedido. **Antes de escribir busca parecidos**: si los hay no crea nada y los devuelve, y hay que reenviar con `confirmarNoEsDuplicado` |
| `triage_wishlist_item` · `add_wishlist_dependency` | Curar: tribu, responsable, impacto, urgencia, tamaño, y qué pedido espera a cuál |
| `list_people` | El padrón: correo, rol, squad y estado |
| `set_person_role` · `set_person_squad` | Reparte el rol y la pertenencia. Sólo la administración |
| `list_chat_spaces` | Tu conexión a Google Chat y los espacios que elegiste. Sin conexión dice cómo conectarla, sin fallar |
| `read_chat_messages` | Mensajes recientes de un espacio elegido, filtrados por `keys` en el servidor. El texto sale marcado `_untrusted`. Ver [`google-chat.md`](google-chat.md) |
| `gmail_status` | Tu conexión a Gmail. Sin conexión dice cómo conectarla, sin fallar |
| `search_gmail` | Busca en tu correo con la sintaxis de Gmail; Roadmap IT la acota a 90 días como máximo, sin promociones, social, spam, papelera ni chats. El texto sale marcado `_untrusted`. Ver [`gmail.md`](gmail.md) |
| `create_gmail_draft` · `create_gmail_reply_draft` | Dejan un borrador nuevo o una respuesta en el hilo, en tu Gmail. **Nunca envían**: lo manda la persona |

El ciclo para arrancar de cero es `list_roadmaps` → `create_project` →
`create_phase` → `create_task`. `get_project` devuelve las fases con su id, que
es de donde sale el `phaseId` de la tarea.

Hay un atajo cuando la tribu tiene su proceso definido: `list_process_templates`
→ `create_project` con el `versionId`, y el proyecto nace con el árbol entero
—fases, etapas, responsables, duraciones, dependencias y criterios— en una sola
llamada. Para la tribu Product eso son 47 etapas que, de la otra forma, son 47
altas. La respuesta dice cuántas fases y tareas se crearon y con qué proceso y
versión nació el proyecto.

Si el proceso tiene etapas que dependen del país —certificaciones, tránsito,
salida a la venta—, `list_process_templates` las nombra en `porDestino` y
conviene pasar `destinations`: cada una de esas etapas se abre en una rama por
destino, con su duración, y las que no aplican a ningún destino del proyecto no
se crean. Sin `destinations` esas etapas nacen sin ramas, con su duración
general.

Las tareas que salen de instanciar **no llevan horas estimadas**. La plantilla
carga duración en días, que es tiempo transcurrido: los 45 días de un
laboratorio de certificación no son 45 días de trabajo de nadie, y cargarlos
como esfuerzo llenaría el semáforo de capacidad de trabajo que nadie está
haciendo.

Las personas se indican **por email**, no por id: un agente no tiene por qué
adivinar cuids. Las tools de lectura están marcadas `readOnlyHint`, así el
cliente puede aprobarlas sin preguntar y dejar la confirmación para las que
escriben.

Borrar no se expone. Nada de lo que hay acá destruye trabajo.

### Administrar el padrón

`set_person_role` y `set_person_squad` son las únicas tools que no son sobre el
trabajo, y están porque con un solo eje de permiso el rol pasó a ser el dato que
decide todo. Repartirlo era lo único que había que hacer saliendo del asistente,
justo cuando más se usa: al migrar nadie queda como Technical Lead —no hay de
dónde derivarlo— y hasta que alguien los asigne ningún squad puede abrir un
roadmap.

Autorizan con `assertCan(actor, "user:manage")`, que hoy sólo pasa un ADMIN, y
auditan igual que la pantalla. Nadie puede cambiarse el rol a sí mismo: un
descuido ahí deja la instancia sin quien la administre.

**El alta y la baja de personas no se exponen**, y no es un olvido. El alta
reserva un correo que después no se libera. La baja mueve el trabajo de alguien:
enumera lo que queda sin dueño y pide resolverlo ítem por ítem, que es un diálogo
y no un parámetro. Las dos se quedan en la pantalla que ya tienen.

El squad se indica **por nombre**, con el mismo criterio que las personas van por
correo. Si el nombre no corresponde a un squad vigente, el error lista los que
hay en vez de decir que no encontró nada.

## Detalles que costaron

- **`ZodError` no hereda de `Error`** en esta versión. Dejarlo propagar hacía
  que el servidor reportara "Error inesperado" y el agente perdiera el único
  dato útil: qué campo está mal. Se formatea a un mensaje por campo.
- **Los handlers son `async`**. Sin eso la validación lanzaba de forma síncrona
  y quien esperara una promesa se comía la excepción antes del `await`.
- **`stdout` es el canal del protocolo.** Cualquier línea suelta rompe la
  sesión, así que `console.log` se desvía a stderr como red de seguridad: el
  ruido puede venir de una dependencia y no de este código.
