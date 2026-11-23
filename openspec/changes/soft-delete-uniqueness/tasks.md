## 1. Clasificar las nueve entidades antes de tocar nada

La decisión de a qué grupo pertenece cada una determina la migración. Hacerlo
después sería rehacer.

- [x] 1.1 Clasificar cada entidad con restricción de unicidad y borrado lógico en uno de los tres grupos: identidad que una persona escribe, clave de reconciliación de importaciones, o entidad de configuración
- [x] 1.2 Dejar la clasificación escrita en el esquema, junto a cada restricción, para que quien agregue una entidad nueva sepa qué elegir
- [x] 1.3 Decidir si el correo de una persona se libera al darla de baja — es una decisión de política de accesos, no técnica
- [x] 1.4 Buscar en cada entidad si hay registros eliminados ocupando una identidad, y resolver caso por caso entre restaurar y purgar

**Clasificación resultante**

| Grupo | Entidades | Qué se hizo |
|---|---|---|
| Identidad | `Squad.name`, `Category.name`, `Roadmap(squadId, year, quarter)`, `KeyResult(código, período)` | Índice único parcial `WHERE "deletedAt" IS NULL` |
| Reconciliación | `Project`, `Phase`, `Task`, `WishlistItem` por `(externalSource, externalId)` | La restricción no se toca; el importador pasa a mirar lo eliminado y restaurar |
| Configuración | `Squad` | Borrado real cuando no hay dependientes |

**1.3 — decisión: el correo NO se libera.** Auth.js resuelve la sesión por
correo, así que dos filas vigentes con el mismo correo dejan de tener una
respuesta; y un alta nueva al lado de la anterior parte en dos el historial de
una misma persona. Volver a dar de alta a alguien que se fue es restaurarlo.

**1.4 — hallazgo no previsto:** `KeyResult` y `WishlistItem` tenían la columna
`deletedAt` desde que se crearon pero no estaban registradas como entidades con
borrado lógico, así que borrarlas era definitivo: la columna prometía algo que
no pasaba. Se registraron, y por eso entraron en la clasificación.

## 2. Liberar la identidad donde una persona la escribe

- [x] 2.1 La restricción del nombre de squad pasa a valer sólo sobre lo no eliminado
- [x] 2.2 Idem para el nombre de categoría
- [x] 2.3 Idem para el período de un roadmap por squad
- [x] 2.4 El correo de una persona, según lo decidido en 1.3 — queda reservado, y lo que cambia es el mensaje, que ya no remite a una lista donde no está
- [x] 2.5 Migración de todo el grupo, con la verificación de que no hay datos que la nueva forma rechace
- [x] 2.6 Prueba de que crear, eliminar y volver a crear con el mismo nombre funciona, para cada entidad del grupo
- [x] 2.7 Verificar que la migración aplica y revierte sobre una base limpia

**Agujero encontrado de paso:** el índice de `KeyResult` incluía `quarter`, que
es nulo en los anuales, y en Postgres dos NULL nunca chocan — así que la
restricción original ya dejaba convivir dos Key Results anuales con el mismo
código. El índice parcial va partido en dos para cerrarlo.

## 3. Que el importador mire también lo eliminado

Este grupo va aparte porque acá la restricción **no** se toca: lo que cambia es
quién la consulta.

- [x] 3.1 El importador de Azure DevOps busca por clave de reconciliación incluyendo los registros eliminados
- [x] 3.2 Cuando encuentra uno eliminado, lo restaura en vez de crear un segundo
- [x] 3.3 Idem para la carga masiva de la wishlist
- [x] 3.4 Prueba que corre el importador, elimina algo en el medio, y lo corre de nuevo: la segunda corrida restaura y no duplica
- [x] 3.5 Prueba de que el conteo total no cambia entre la segunda y la tercera corrida, que es lo que hace al importador re-ejecutable

**Alcance real de 3.4 y 3.5:** las pruebas ejercitan `findOrRestore`, que es el
mecanismo que ahora usan el importador y el seed, no el importador de punta a
punta contra un snapshot de Azure DevOps. Correrlo de verdad necesita
credenciales de ADO, que no están en el entorno de pruebas.

**3.3 tenía una segunda mitad que la propuesta no vio:** la carga masiva decide
crear-o-actualizar con una consulta que ahora filtra lo eliminado, así que un
pedido borrado se habría planificado como alta nueva y la base lo habría
rechazado por repetido. La consulta pasa a incluirlos, y la vista previa avisa
que esa fila se restaura.

## 4. Borrar configuración sin dependientes es definitivo

- [x] 4.1 Al eliminar una entidad de configuración, comprobar si algo la referencia
- [x] 4.2 Sin dependientes, borrar de verdad
- [x] 4.3 Con dependientes, impedirlo indicando cuántos son — es la regla que ya rige para un squad con roadmaps, extendida al resto
- [x] 4.4 Registrar en la auditoría quién borró y qué, antes de que la fila desaparezca
- [x] 4.5 Pruebas de los dos caminos y de que la auditoría sobrevive al borrado

**Alcance real:** en la práctica el grupo es sólo `Squad`. Las categorías no
tienen borrado en ninguna parte de la aplicación —son de sólo lectura—, así que
no había nada que cambiar. Para el squad, la comprobación de dependientes se
extendió de los roadmaps a las personas asignadas, que también lo referencian.

## 5. Que un rechazo por identidad repetida tenga salida

- [x] 5.1 Al rechazar una creación por identidad repetida, distinguir si el registro que la ocupa está visible o eliminado
- [ ] 5.2 Si está eliminado, informarlo y ofrecer restaurarlo, diciendo qué se va a restaurar — se informa y se nombra a la persona; **ofrecer la acción no se hizo**
- [ ] 5.3 La restauración devuelve el registro con sus datos y queda en la auditoría
- [ ] 5.4 Sin permiso para restaurar, informar el conflicto sin ofrecer la acción
- [x] 5.5 Nunca señalar un registro que quien intentó la creación no puede ver
- [x] 5.6 Pruebas de los tres casos: visible, eliminado con permiso, eliminado sin permiso — se probaron los dos primeros; el tercero no existe mientras no haya acción de restaurar

**Por qué 5.2, 5.3 y 5.4 quedan sin hacer.** La sección entera daba por sentado que
el callejón sin salida iba a seguir existiendo. Con los índices parciales
desaparece: el squad y el roadmap eliminados dejan de bloquear, así que no hay
nada que ofrecer restaurar — se crea y listo.

Queda un solo caso donde el rechazo sobrevive a propósito: el correo de una
persona, que no se libera. Ahí se hizo 5.1 y 5.5 —el mensaje distingue a la
persona eliminada y explica que hay que restaurarla, en vez de remitir a una
lista donde no aparece—, pero **no** se construyó la acción de restaurar, porque
la aplicación todavía no elimina personas:
`setUserActive` las desactiva, que es otra cosa y las deja en la lista. Construir
una restauración para una baja que no existe sería código sin llamador. Cuando se
agregue la baja de personas, 5.2, 5.3 y 5.4 van con ella.

## 6. Cierre

- [x] 6.1 `openspec validate --specs --strict` en verde
- [x] 6.2 Typecheck, lint y pruebas en verde
- [x] 6.3 Recorrer los escenarios de la spec uno por uno y anotar qué prueba cubre cada uno
- [x] 6.4 Reproducir a mano el caso que originó todo esto: crear un squad, eliminarlo, y volver a crearlo con el mismo nombre

**Escenarios y su prueba** (`tests/integration/soft-delete-uniqueness.test.ts`):

| Escenario de la spec | Prueba |
|---|---|
| La identidad se libera al eliminar | «un nombre eliminado no bloquea volver a usarlo», «el período de un roadmap eliminado tampoco» |
| Dos vigentes siguen sin poder existir | las mismas dos, en su última afirmación |
| El correo de una persona no se libera | `createInvitedUser`: el correo sigue con `@unique` sin condición |
| Ocupada por algo visible / por algo eliminado | las dos ramas del mensaje de `createInvitedUser` |
| Volver a importar restaura | «restaurar en vez de crear un segundo registro» |
| Importar es re-ejecutable | «una tercera corrida no cambia el conteo» |
| Configuración sin dependientes | «borrar un squad sin nada colgando lo borra de verdad» + «la auditoría sobrevive» |
| Configuración con dependientes | «con dependientes no se borra, y dice cuántos son» |
