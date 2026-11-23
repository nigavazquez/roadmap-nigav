## Context

El proceso que este cambio sostiene ya existe y se practica: un Google Form
alimenta una planilla, alguien la cura, se prioriza, se estima. Lo que no existe es
el soporte. Las decisiones de abajo salen de mirar la planilla real con la que se
cargó el Q3 —129 filas— y de reconocer qué partes del repositorio ya resuelven el
problema.

Cuatro restricciones que no se negocian:

- **Producción es el ambiente.** No hay stage. Todo lo nuevo nace apagado y no toca
  ninguna tabla existente.
- **Una sola instancia.** Un contenedor de aplicación detrás de Caddy en un EC2, sin
  balanceador ni réplicas. Eso habilita soluciones simples y las limita a la vez.
- **La planilla es de sólo lectura.** Es fuente de referencia, no de importación, y
  nada de lo que se construya acá la modifica.
- **`capacity-planning` quedó inconcluso.** Ningún diseño nuevo se apoya en él.

El intento anterior existió y se retiró entero. Hay que decir en qué se equivocó
para no repetirlo: exigía Key Result obligatorio —tres de cada cuatro pedidos reales
no lo tienen—, derivaba la situación del pedido con tres criterios distintos que no
coincidían entre sí, y terminaba en "priorizado" sin conectar con el trabajo.

## Goals / Non-Goals

**Goals:**

- Que la ronda de carga sea un objeto con ciclo y con candado, por tribu.
- Que las dependencias entre pedidos y entre tribus sean datos que el orden respeta,
  y no notas que alguien lee tarde.
- Que estimar arranque de una propuesta fundada en el código, las reuniones y lo ya
  hecho, sin que esa propuesta ancle al equipo.
- Que el pedido validado termine siendo trabajo planificado real.
- Que todo lo anterior se pueda operar también desde un asistente por MCP.

**Non-Goals:**

- **No se importa la planilla.** Se usó para saber qué tiene que tolerar el modelo.
- **No se reemplaza el Google Form en este cambio.** El formulario de la aplicación
  cubre los mismos campos; migrar la captura es una decisión del área, no un
  requisito técnico.
- **No se toca la capacidad.** Las horas aterrizan en la tarea; lo que la capacidad
  haga con ellas es asunto de esa capacidad.
- **No vuelve el catálogo de Key Results.** El impacto se declara como referencia de
  OKR o como KPI en el propio pedido.
- **No hay reestimación automática.** Si el trabajo cambia, se estima de nuevo a mano.

## Decisions

### La ronda es por tribu, y el candado es la ausencia de fecha de cierre

Una ronda por tribu y no una global: cada tribu junta y cierra a su ritmo, que es
como ya trabajan. El costo es que un pedido puede depender de una tribu que todavía
no cerró; se paga mostrándolo, no prohibiéndolo.

El candado se implementa como **un campo de cierre que, por estar escrito, bloquea**
—no como una máquina de estados—. En el repositorio no existe ninguna guarda de
transición: los enums de estado no impiden nada. El precedente más cercano es
`ProcessTemplate.retiredAt`, un campo que se escribe una vez y cuya sola presencia
cambia lo que se puede hacer. Se calca.

*Alternativa descartada:* una tabla de transiciones permitidas. Sería la primera del
repositorio, y resolvería un problema que hoy tiene un solo caso.

### La reapertura es una fila, no un renglón de auditoría

Reabrir guarda el motivo en su propia tabla, además de auditarlo. "Cuántas veces y
por qué se reabrió esta ronda" es una pregunta que el área va a hacer, y contestarla
leyendo el registro de actividad sería reconstruirla cada vez.

La mecánica del motivo obligatorio ya está resuelta en **bloquear una tarea**:
textarea obligatorio en el diálogo, la acción valida que no esté vacío, el servicio
lo persiste en la entidad **y** lo audita. Se calca esa cadena entera.

### Las dependencias se modelan dos veces porque son dos cosas

Dependencia a **tribu** (la tribu que tiene que hacer algo antes) y dependencia a
**pedido** (un trabajo concreto que va primero). En la planilla ambas viven en dos
columnas de texto, y la segunda ya se usa a mano. Lo que no es ninguna de las dos
—un proveedor externo, un sistema de terceros— queda como nota, separada, porque
fingir que se puede resolver contra un catálogo es lo que ensucia los datos.

La validación de ciclos **no se escribe**: `findCycles()`
(`src/modules/process-templates/validation.ts`) ya es un DFS de tres colores que
reporta el lazo completo y normaliza la rotación para no repetirlo, con pruebas
contra un ciclo real del proceso NPI. Se generaliza para recibir el grafo por
parámetro; hoy está atado a claves de plantilla.

### Priorizar produce un orden, no baldes

La planilla ya tiene P1/P2/P3, y no alcanza: treinta y cinco pedidos empatados en P2
no dicen cuál va primero. La etapa produce una **secuencia**; P1/P2/P3 sobrevive como
valor declarado.

El orden propuesto sale de las capas de dependencia y, dentro de cada capa, de:
impacto declarado, puntaje, cuántos pedidos desbloquea, y penalización si depende de
una tribu que sigue abierta. El cálculo hacia adelante ya existe en
`scheduleForward()` (`src/modules/process-templates/plan.ts`); se le extrae la parte
de orden, hoy mezclada con el cálculo de fechas.

El ajuste manual **avisa y no prohíbe**: quien conduce puede saber algo que el grafo
no, y un sistema que le dice que no a la persona que sabe es un sistema que se deja
de usar.

### La propuesta del agente corre dentro de la aplicación, con credencial propia

Corre server-side, con una cuenta de servicio de la aplicación, para que el botón
funcione sin que nadie tenga una terminal abierta y para que todos vean lo mismo.

Se le dan **herramientas de lectura acotada** —buscar en repositorio, leer archivo,
buscar transcripción, consultar el historial de la aplicación— en vez de precargarle
todo el contexto: gasta menos, se enfoca mejor, y deja registrado qué miró. Cada
tarea propuesta guarda sus referencias; cada fuente que no aportó nada se declara.

*Alternativa descartada:* que la corrida la haga un asistente externo por MCP. Es
más barata de construir y no requiere credenciales nuevas, pero deja el proceso
dependiendo de que alguien se acuerde de correrlo.

**Riesgo asumido:** la cuenta de servicio ve repositorios privados. Alcance de sólo
lectura, y lo citado queda registrado para poder auditarlo.

### La estimación propuesta se reserva hasta que el equipo cante la suya

Es la única razón por la que el orden de la sesión importa. Una cifra de la máquina
mostrada antes deja de ser una propuesta y pasa a ser un ancla, y entonces la
sesión no mide lo que el equipo cree: mide qué tan convincente fue el agente.

La brecha entre ambas se guarda con su motivo cuando es grande. Con el tiempo eso
dice **dónde** el agente se equivoca sistemáticamente, que es lo que permite
corregirlo.

### El canal en vivo es SSE en memoria, y es una decisión con fecha de vencimiento

Hay una sola instancia, así que un publicador en memoria alcanza y no hace falta
coordinación distribuida. SSE y no WebSocket porque el flujo es de una sola
dirección —el servidor avisa, el cliente vota por una acción común—.

**Hay que tocar el proxy**: hoy comprime todo sin excepciones, y comprimir un flujo
de eventos lo buferea en silencio. Es el modo de falla clásico, y aparece sólo en
producción.

*Queda dicho ahora para no descubrirlo después:* si algún día hay dos instancias,
esta pieza y el trabajo en segundo plano cambian los dos.

### Convertir reusa el escritor de árbol de las plantillas

`instantiateTemplate()` ya escribe un árbol de fases y tareas en una transacción
todo-o-nada, con código asignado, línea base congelada al nacer, relaciones de
precedencia y un solo recálculo del proyecto al final. Convertir un pedido estimado
es el mismo acto. Se extrae la función que escribe el árbol, hoy acoplada a la
expansión de plantillas.

Dos diferencias: acá **sí** se escriben las horas —es el resultado de la sesión— y
las dependencias entre pedidos se traducen a relaciones de precedencia entre tareas,
cuidando la dirección, que está documentada y es contraintuitiva.

### El duplicado se detecta en la aplicación, no en la base

La comparación corre sobre los pedidos de una ronda —del orden de cien— así que una
similitud calculada en código alcanza, es determinista y se puede probar sin base.
Evita además sumar una extensión de Postgres a una instalación que hoy no tiene
ninguna.

La comparación es **dentro de la tribu**: el mismo problema pedido a dos tribus son
dos trabajos distintos.

## Risks / Trade-offs

- **El agente cuesta dinero por corrida** → cada corrida guarda su consumo y su
  costo; el trabajo tiene techo de gasto; la funcionalidad nace apagada por bandera.
- **El agente puede proponer un desglose pobre si no encuentra material** → está
  obligado a declarar qué fuente no aportó nada, y a no proponer desglose cuando no
  hubo contexto. Es preferible una propuesta vacía y honesta a una inventada.
- **Una tribu puede cerrar su ronda dependiendo de otra que no cerró** → no se
  prohíbe, se señala: el pedido queda marcado como comprometido antes de tiempo. En
  el Q3 real eso habrían sido 20 de 52 pedidos.
- **El canal en vivo y el trabajo en segundo plano dependen de que haya una sola
  instancia** → documentado acá y en el código, con el camino de salida nombrado.
- **La captura queda duplicada mientras el Google Form siga vivo** → es una decisión
  del área. El alta por MCP y la del formulario comparten el mismo servicio, así que
  el día que el Form se apague no cambia nada del modelo.
- **Ocho tablas nuevas de una sola vez** → nacen aisladas: la única relación con el
  trabajo existente es de salida, y el cambio se puede revertir tirando el bloque
  sin tocar nada más.

## Migration Plan

No hay datos que migrar: la planilla se lee, no se importa. El despliegue es aditivo
—tablas nuevas, ninguna columna existente cambia— y la funcionalidad nace detrás de
una bandera de entorno, así que el camino de vuelta es apagarla.

El único paso que no es aditivo es el ajuste del proxy para el canal en vivo, y es
reversible por sí solo.

## Open Questions

- **Qué pasa con `openspec/changes/unplanned-work/`**, que describe esta misma
  conversión a trabajo compartida entre wishlist, pedidos urgentes y bugs. Este
  cambio la absorbe para el camino de la wishlist; hay que decidir si esa propuesta
  se reescribe sobre esta base o se archiva.
- **El umbral de la brecha de estimación** arranca en el doble o la mitad. Es un
  número puesto a ojo: hay que recalibrarlo con las primeras rondas reales.
- **Qué repositorios mira el agente por tribu.** Arranca con lo declarado a mano;
  si el catálogo crece, merece ser configuración de la tribu y no del código.
