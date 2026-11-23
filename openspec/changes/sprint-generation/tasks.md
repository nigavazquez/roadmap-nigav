## 1. La regla, en el dominio

- [x] 1.1 Mover la duración del sprint y la función que renumera desde el importador a las funciones puras del dominio, re-exportándolas para no romper lo que ya las usa
- [x] 1.2 Función que devuelve el arranque del primer sprint de un año: el primer lunes
- [x] 1.3 Función que genera la serie de un año, con ancla opcional
- [x] 1.4 Nombre visible derivado del año y el número
- [x] 1.5 Pruebas unitarias, incluida la que compara la numeración generada con la que renumera lo importado, sobre tres años

## 2. El servicio

- [x] 2.1 Generar los sprints de un año para un squad, salteando los que ya existen
- [x] 2.2 Anclar a los sprints existentes usando su número guardado, no uno derivado
- [x] 2.3 Informar cuántos se crearon, cuántos ya estaban y de dónde salió el ancla
- [x] 2.4 Eliminar un sprint sólo si no tiene tareas ni capacidad
- [x] 2.5 Acciones con el permiso de quien conduce el squad
- [x] 2.6 Pruebas de integración: año completo, re-ejecución, anclaje a importados, unicidad de números, y los dos caminos de eliminación

## 3. La pantalla

- [x] 3.1 Listado de sprints en configuración, con período, carga y cuáles vinieron de una importación
- [x] 3.2 Generar el año desde ahí, eligiendo squad y año
- [x] 3.3 Marcar el sprint en curso
- [x] 3.4 Estado vacío que explique qué pasa sin sprints
- [x] 3.5 Ocultar las acciones a quien no puede administrarlas

## 4. Cierre

- [x] 4.1 `openspec validate --specs --strict` en verde
- [x] 4.2 Typecheck, lint, pruebas y build en verde
- [ ] 4.3 Generar el año en curso para los cuatro squads de producción, una vez desplegado
