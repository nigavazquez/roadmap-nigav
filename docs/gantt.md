# Gantt

## Qué resuelve hoy

Jerarquía proyecto → fase → tarea → subtarea con colapsar/expandir, barras
resumen derivadas de los hijos, línea de hoy con auto-scroll, y la "cola" de
atraso que pinta desde el fin planificado hasta hoy.

Sobre esa base se agregó lo que le faltaba para servir como instrumento de
planificación y no sólo como informe.

## Dependencias

Las relaciones `PRECEDES` entre tareas se dibujan como flechas del fin de la
predecesora al inicio de la sucesora. Es lo que permite responder *"si esto se
corre, ¿qué más se corre?"* — sin eso un Gantt es un gráfico de barras ordenado
por fecha.

Las flechas se dibujan **sólo entre filas visibles**: si una punta está
colapsada o la dejó afuera el filtro, la flecha apuntaría a la nada.

Una flecha **roja** marca una precedencia violada: la sucesora arranca antes de
que termine la predecesora. Es un conflicto de planificación que hasta ahora no
se veía en ningún lado.

## Línea base

`Task.baselineStart` / `baselineEnd` guardan las fechas **comprometidas**. Se
congelan la primera vez que la tarea tiene plan y no se vuelven a tocar:
`startDate`/`dueDate` se mueven al replanificar, la línea base no.

En el gráfico aparece como una línea punteada debajo de la barra, **sólo cuando
el plan efectivamente se movió** — si coinciden sería una línea repetida debajo
de cada barra. El tooltip dice cuántos días se corrió.

Sin esto no se podía responder la pregunta de gobierno: *"¿cuánto nos corrimos
respecto de lo que prometimos?"*. Al migrar, las 154 tareas que ya tenían fechas
las tomaron como línea base; es la mejor aproximación disponible porque no hay
historial de fechas previo.

## Cobertura

Arriba del gráfico se avisa cuántas tareas **no se muestran por no tener
fechas** (hoy 34 de 188, un 18 %). Antes se omitían en silencio y el gráfico se
leía como si fuera todo el trabajo.

## Sprints en la línea de tiempo

Los sprints del squad se dibujan como **bandas verticales alternadas** detrás de
las barras, con sus nombres en una franja de la cabecera y el sprint en curso
resaltado. Es la referencia de planificación real del equipo, que el calendario
solo no da.

Las bandas van con opacidad muy baja a propósito: tienen que orientar sin
competir con las barras ni con la línea de hoy.

## Escala

Selector Día / Semana / Mes. El ancho de día era una constante de 28 px, lo que
obligaba a scrollear ~10.000 px para un roadmap anual.

La cabecera se adapta a la escala, porque con 10 px o 4 px por día los números
se encimaban y no se leía nada:

| Escala | Segunda fila |
|---|---|
| Día | número de día |
| Semana | `sem 34` (semana ISO) |
| Mes | ninguna — el mes ya está en la fila de arriba |

Dice `sem 34` y no `S34` porque con la franja de sprints `S17` ya significa
Sprint 17, y dos numeraciones con la misma inicial se confunden.

## La ventana de scroll

El gráfico era un `overflow-x-auto` sobre su alto natural. Con 225 filas eso
deja la **barra de scroll horizontal al pie de 9.000 px**: para desplazarse en
el tiempo había que bajar la página entera hasta el final, y ahí ya no se veía
la cabecera con los meses. Es decir, no había forma de ver a la vez lo que se
mueve y la referencia contra la que se mueve.

Ahora el gráfico toma el alto que sobra (`flex-1` dentro de una columna a
`h-full`) y scrollea **en los dos ejes adentro de esa ventana**. La barra
horizontal queda siempre al pie de lo visible, y la cabecera va `sticky top-0`,
igual que la columna de nombres ya era `sticky left-0`.

El alto sale del layout y no de un `calc()` de viewport: arriba del gráfico hay
filtros que envuelven, el aviso de tareas sin fechas y la leyenda, todo de alto
variable. Cualquier número fijo se desfasa en la primera pantalla angosta.

Al pegar la cabecera hubo que ordenar las capas, y salió a la luz un defecto que
ya estaba: las flechas de precedencia (`z-20`) se dibujaban **sobre** la columna
de nombres (`z-10`) al scrollear en horizontal. El orden quedó bandas de sprint
→ línea de hoy (`z-10`) → flechas (`z-20`) → columna de nombres (`z-30`) →
cabecera (`z-40`, su esquina `z-50`).

La cabecera necesita fondo **opaco**: con `bg-muted/50` las filas se
transparentaban por debajo al pasar. El opaco va en el contenedor y el tinte en
los hijos, así el sombreado de fin de semana sigue distinguiéndose.

## Altura de las barras

Las barras eran de 8 px en filas de 34: demasiado finas para un Gantt. Pasaron a
**18 px las de resumen y 24 px las de tarea, en filas de 42**. La barra de tarea
lleva el avance adentro, así que con más alto se lee de verdad.

## Las tareas ya estaban; el problema era encontrarlas

El árbol siempre incluyó las tareas: proyecto → fase → tarea → subtarea, 225
filas en total. Con todo desplegado son **~9.400 px de alto**, así que al abrir
el Gantt se veían los primeros proyectos y el resto quedaba enterrado.

Ahora **las fases arrancan colapsadas** y los proyectos abiertos, que es la
vista útil de entrada. Desplegar todo sigue estando en la barra.

## Trabajo simultáneo

Arriba del gráfico hay una banda con **cuántas tareas hay abiertas cada día**:
las que tienen rango de fechas, cuyo rango contiene ese día, y que no están
cerradas. Se escala al máximo del rango visible —el pico es lo que importa— y lo
dice al costado.

**Sólo cuentan las tareas hoja.** Una tarea con subtareas no es trabajo en sí
misma: contarla junto a sus hijas suma dos veces lo mismo. Sobre los datos
actuales la diferencia es grande —45 contando todas contra **39** contando sólo
hojas— y el número inflado además cambiaba según la vista, porque en el árbol
una tarea padre toma como rango la envolvente de sus hijas.

Para que la vista por persona pueda distinguirlas, la fila lleva un
`hasSubtasks` que viene del dato: ahí el árbol se aplana y una tarea padre
quedaría pasando por hoja.

## Vista por persona

El selector **Por proyecto / Por persona** cambia el agrupamiento sin perder los
filtros. En la vista por persona hay una fila por responsable con la cantidad de
tareas al lado y sus barras debajo, ordenadas de más cargado a menos, con "Sin
asignar" al final: es una bolsa, no una persona.

Es la lectura que responde *"¿cuántas cosas tiene cada uno abiertas al mismo
tiempo?"*. Sobre los datos actuales: Fede Navarro 33 tareas, Hugo Castro 32,
Iván Romero 23, Elena Gómez 7, y **93 sin asignar**.

## Paralelización por responsable

Cada fila de persona dibuja **su propio trabajo simultáneo** día por día, en el
lugar donde antes iba una barra resumen que para una persona no significaba
nada, y lleva su pico al lado del nombre.

| Persona | Tareas | Pico en paralelo |
|---|---:|---:|
| Fede Navarro | 33 | 14 |
| Hugo Castro | 32 | 11 |
| Sin asignar | 93 | 10 |
| Iván Romero | 23 | 5 |
| Elena Gómez | 7 | 2 |

El pico global (39) es mayor que la suma de los individuales porque incluye
tareas de gente distinta abiertas el mismo día.

**El responsable también se ve en el árbol por proyecto**, en un **renglón
aparte** debajo del título. Al lado del título los dos competían por los mismos
340 px de la columna y se cortaban a la mitad: no se leía ninguno de los dos.
Apilado, el título usa todo el ancho y el nombre entra completo.

En la vista por persona ese renglón lo ocupa el **proyecto** de la tarea, que es
lo que falta cuando ya están agrupadas por quién.

## Lo que sigue faltando

- **Ruta crítica.** Ahora es viable —están las dependencias y la línea base—
  pero no está implementada. Sin ella no se sabe cuál de las 24 tareas vencidas
  tiene holgura y cuál empuja la fecha final.
- **Arrastrar para replanificar.** El Gantt sigue siendo de sólo lectura: para
  mover una fecha hay que ir al formulario de la tarea.
- **Capacidad sobre la línea de tiempo.** `/capacity` sabe quién está
  sobreasignado por sprint; el Gantt no lo usa.
- **Días hábiles.** El fin de semana se sombrea en la cabecera, pero no entra en
  el cálculo de duración: una tarea de 5 días hábiles que cruza un sábado se
  dibuja corrida.
- **Virtualización.** Se renderizan las 233 filas de una; crece linealmente.

## Navegar desde el Gantt

El proyecto y la fase **navegan** al detalle del proyecto: su contenido es toda
una pantalla.

La tarea **abre su detalle sin salir del Gantt**. Es lo que se quiere al ver que
algo se corrió: mirarlo, no perder el gráfico y tener que volver a encontrar la
fila.

El detalle se pide **al abrir** y no viene con la fila: el Gantt tiene cientos de
filas y casi ninguna se abre, así que mandar los datos de todas por adelantado
sería pagar de más en cada carga (`getTaskDetail` resuelve el contexto completo
—proyecto, fase, sprint, responsable, bloqueo— en una consulta).

El botón **Editar** del modal sí navega, a `/projects/{id}?task={taskId}`, que
abre esa misma tarea del otro lado: editar necesita las fases del proyecto y la
lista de usuarios, y eso no se justifica traer al Gantt.

Para eso el chevrón pasó a ser un botón aparte: antes **toda la fila** era el
botón de desplegar, así que no había dónde poner el enlace.

## El número sobre el bloque

Una barra resumen colapsada lleva la cantidad de elementos que esconde. Sólo
**colapsada**: desplegada se cuentan las filas de abajo, y la barra baja al 45 %
de opacidad, con lo que el número quedaría ilegible. Va en blanco con una sombra
mínima, que es lo que lo sostiene también sobre las barras claras.

Hoy se dibuja en 18 fases: son las que tienen al menos una tarea con fechas, las
únicas que pueden dibujar barra.
