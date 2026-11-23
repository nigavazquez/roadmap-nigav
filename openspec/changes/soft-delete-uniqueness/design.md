## Context

El borrado lógico se implementa con una extensión del cliente de base de datos:
las lecturas reciben un filtro que excluye lo eliminado, y borrar se convierte en
marcar. Funciona bien y está probado.

Lo que nadie miró es qué pasa con las restricciones de unicidad. La base no sabe
nada del borrado lógico: para ella una fila marcada sigue siendo una fila, y sigue
ocupando su nombre. El resultado es un estado del que no se sale desde la
interfaz: el registro no aparece en ninguna pantalla y a la vez impide crear otro.

Se reprodujo el caso completo:

```
crear una entidad y marcarla como eliminada  →  se crea
¿la ve la aplicación?                        →  no
crear otra con el mismo nombre               →  la base la rechaza por repetida
```

Las nueve entidades afectadas no son el mismo problema, y ahí está la decisión
principal de este diseño.

## Goals / Non-Goals

**Goals:**

- Que un registro eliminado no bloquee crear otro con la misma identidad.
- Que la aplicación nunca rechace algo señalando un registro que quien lo intentó
  no puede ver.
- No romper la reconciliación de importaciones, que depende de esas mismas claves.

**Non-Goals:**

- Sacar el borrado lógico. Cumple su función y la auditoría depende de él.
- Una pantalla de papelera para ver y restaurar todo lo eliminado. Puede tener
  sentido más adelante; acá alcanza con resolver el conflicto donde aparece.
- Cambiar cómo se comportan las lecturas. El filtro actual es correcto.

## Decisions

### Tres estrategias, no una

Las nueve entidades se dividen por para qué sirve su restricción.

**Identidades que una persona escribe** —el nombre de un squad, el de una
categoría, el correo de una persona, el período de un roadmap—. Acá la restricción
existe para evitar duplicados a los ojos de quien usa la aplicación. Que valga
sobre registros invisibles no protege nada. Pasa a valer sólo sobre lo no
eliminado.

**Claves de reconciliación de importaciones** —el par origen e identificador
externo de proyectos, fases, tareas y pedidos—. Acá la restricción no está para
evitar duplicados visibles: está para que una segunda corrida del importador
encuentre lo que ya cargó en vez de duplicarlo. **No se toca.** En su lugar, el
importador pasa a considerar también lo eliminado al buscar qué actualizar, que es
el comportamiento que hace falta: si algo se borró y volvió a aparecer en el
origen, corresponde restaurarlo, no crear un segundo registro.

**Entidades de configuración sin dependientes** —un squad recién creado, una
categoría que nadie usó—. Marcar como eliminado algo de lo que nada depende no
protege ninguna historia. El borrado pasa a ser definitivo cuando no hay
dependientes, y a estar impedido cuando los hay, que es la regla que ya rige para
un squad con roadmaps.

### El importador no puede perder su clave

Es la restricción más fuerte del diseño y conviene dejarla escrita: seis lugares
del código usan una clave compuesta para actualizar o insertar según exista o no
—el importador de Azure DevOps en cinco, la carga masiva de la wishlist en uno—.

Si esa restricción pasara a valer sólo sobre lo no eliminado, la base dejaría de
garantizarla y el acceso por esa clave dejaría de estar disponible. Los seis
lugares dejarían de funcionar y habría que reescribirlos con una búsqueda previa,
que es más código y una condición de carrera nueva.

Por eso ahí la solución es la contraria: la restricción queda como está y el que
cambia es el importador, que empieza a mirar también lo eliminado.

### Restaurar antes que crear

Para las identidades que una persona escribe, además de liberar la restricción
conviene resolver el caso que ya ocurrió: alguien elimina algo y después quiere
"volver a crearlo".

La aplicación detecta que la identidad la ocupa un registro eliminado y ofrece
restaurarlo. Se prefiere ofrecer y no restaurar solo: crear algo nuevo con el
mismo nombre y recuperar lo viejo son intenciones distintas, y adivinarlas trae
sorpresas —un squad restaurado vuelve con su líder y sus tribus, que puede no ser
lo que alguien quería—.

### La migración se puede aplicar sin ventana

Cambiar la forma de una restricción de unicidad no toca datos. Lo único que hay que
verificar antes es que no existan hoy dos registros que la nueva forma permitiría y
la vieja no: eso no puede pasar, porque la nueva es más permisiva.

Sí hay que revisar el estado inverso: registros eliminados que están bloqueando
identidades. Se purgaron a mano los dos que se encontraron en squads; hay que
mirar las otras ocho entidades antes de dar el trabajo por terminado.

## Risks / Trade-offs

- **Romper el re-sync de importaciones** → es el riesgo más caro y el motivo de que
  las claves de reconciliación no se toquen. Se cubre con una prueba que corre el
  importador dos veces sobre datos donde algo fue eliminado en el medio, y verifica
  que la segunda corrida restaura en vez de duplicar.

- **Borrar deja de ser recuperable en algunos casos** → se acota a entidades de
  configuración sin dependientes, donde lo que se pierde es un nombre y una lista
  de tribus. Y la auditoría sigue registrando quién borró qué, que es lo que
  importa para rendir cuentas.

- **Restaurar puede devolver algo inesperado** → un registro restaurado vuelve con
  todo lo que tenía. Por eso se ofrece explícitamente en vez de hacerlo solo, y
  por eso la acción dice qué se va a restaurar antes de hacerlo.

- **Nueve entidades, tres estrategias** → hay que dejar escrito en el esquema a qué
  grupo pertenece cada una, o el próximo que agregue una entidad va a elegir mal.

## Migration Plan

Una migración por cada restricción que pase a valer sólo sobre lo no eliminado.
Sin cambios de columnas y sin pérdida de datos.

Antes de aplicarla, revisar en cada entidad si hay registros eliminados ocupando
una identidad, y decidir caso por caso entre restaurar y purgar. Es lo que ya se
hizo a mano con los dos squads.

Para volver atrás alcanza con restablecer la forma anterior de la restricción, y
sólo falla si en el medio se crearon dos registros que la vieja no permitía.

## Open Questions

- **Qué cuenta como entidad de configuración.** Squad y categoría son claras. El
  roadmap tiene proyectos colgando, así que probablemente no. Conviene enumerarlo
  en el esquema en vez de decidirlo caso por caso.

- **Si el correo de una persona debe liberarse.** Dar de baja a alguien y volver a
  darle de alta es un caso real, pero también lo es que su correo quede reservado
  para no confundir historiales. Hay que decidirlo con la política de accesos, no
  con la técnica.

- **Si hace falta una pantalla para ver lo eliminado.** Con el conflicto resuelto
  donde aparece puede no hacer falta. Conviene esperar a ver si alguien la pide.
