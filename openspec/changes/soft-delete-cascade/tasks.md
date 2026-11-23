## 1. La regla

- [x] 1.1 Extraer del esquema la lista de relaciones `onDelete: Cascade` cuyos dos extremos tienen borrado lógico
- [x] 1.2 Declarar esa lista en la extensión, con el comentario de que se copia del esquema
- [x] 1.3 Función recursiva que marca los descendientes, alcanzando sólo lo que está vivo
- [x] 1.4 Engancharla en `delete` y en `deleteMany`, con una sola marca de tiempo por operación
- [x] 1.5 Dejar `AdHocRequest` afuera y escribir por qué: su relación es `SetNull`

## 2. Unificar el mecanismo

- [x] 2.1 `deleteTask` pasa a usar `delete` en vez de recorrer el subárbol a mano
- [x] 2.2 Eliminar `collectDescendantIds`, que queda sin llamador
- [x] 2.3 Verificar que las pruebas existentes de borrado de subtareas siguen pasando sin cambios

## 3. Pruebas

- [x] 3.1 Contra las funciones que usan las pantallas —listado, tablero, capacidad—, no contra la columna
- [x] 3.2 Borrar un proyecto arrastra fases, riesgos, hitos y el subárbol de tareas
- [x] 3.3 Borrar un roadmap arrastra sus proyectos y el trabajo de cada uno
- [x] 3.4 Lo que ya estaba eliminado conserva su propia fecha
- [x] 3.5 La cascada atraviesa un nodo ya eliminado y alcanza a sus descendientes vivos — reproduce el incidente de producción, y se verificó que falla sin el arreglo

## 4. Reparar lo que ya está suelto

- [x] 4.1 Script que encuentre los huérfanos vivos con padre eliminado, por cada relación de la tabla
- [x] 4.2 Que informe antes de escribir, y marque con la fecha de eliminación del padre
- [ ] 4.3 Correrlo en producción y dejar constancia de cuántos había

**Estado de producción, medido antes de desplegar:** un solo huérfano, una fase
cuyo proyecto está eliminado. Ninguna tarea ni proyecto suelto. Es poco porque la
base se vació hace pocos días; el script queda igual, porque el problema se
reproduce con cada borrado hasta que este cambio esté arriba.

**El script se verificó fabricando un huérfano a mano**, no sólo corriéndolo
contra una base limpia: sobre una base sin nada suelto, un script roto y uno
correcto dicen lo mismo.

## 5. Cierre

- [x] 5.1 `openspec validate --specs --strict` en verde
- [x] 5.2 Typecheck, lint y pruebas en verde
