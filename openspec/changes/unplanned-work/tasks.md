## 1. El momento del compromiso

Va primero porque de él se deriva todo lo demás.

- [ ] 1.1 `Roadmap.committedAt`, opcional, que se sella al salir de borrador
- [ ] 1.2 Que no se reescriba al volver a borrador y salir de nuevo
- [ ] 1.3 Dejarlo nulo en los roadmaps existentes, sin rellenar
- [ ] 1.4 Migración

## 2. La marca de no planificado

- [ ] 2.1 Función pura en `src/lib/business.ts` que responda si algo estaba planificado, a partir de su fecha de creación y del compromiso de su roadmap
- [ ] 2.2 Que devuelva "no se sabe" —y no "estaba planificado"— cuando el roadmap no comprometió su plan
- [ ] 2.3 Exponerla en las consultas de proyecto, fase y tarea
- [ ] 2.4 Marca visible en el listado de proyectos, el tablero y la línea de tiempo
- [ ] 2.5 Que un período pueda informar qué proporción de su trabajo no estaba planificada
- [ ] 2.6 Pruebas de los tres casos: antes, después, y sin compromiso

## 3. El bug como clase de trabajo

- [ ] 3.1 `WorkKind.BUG`, con su etiqueta en el catálogo
- [ ] 3.2 Enumeración de severidad, con cada nivel descrito por lo que le pasa a quien lo sufre
- [ ] 3.3 `Task.severity`, opcional en el modelo
- [ ] 3.4 Exigirla cuando la clase es bug y rechazarla en el resto, en el esquema de validación
- [ ] 3.5 Factor de estimación propio para el arreglo, cerca de 1
- [ ] 3.6 Severidad visible donde ya se ve la prioridad, sin confundirse con ella
- [ ] 3.7 Que un período pueda informar qué parte de su trabajo fue arreglar

## 4. La puerta de entrada

- [ ] 4.1 `AdHocRequest` gana clase —pedido o defecto—, origen —interno o externo— y severidad
- [ ] 4.2 Quien pide pasa de texto libre a persona del sistema
- [ ] 4.3 Migración de los pedidos existentes: la clase queda en pedido y el origen sin declarar, porque inventarlo sería afirmar algo que nadie dijo
- [ ] 4.4 Resolver el texto libre existente contra las personas del sistema donde se pueda, y dejar el resto sin resolver antes que adivinar
- [ ] 4.5 El formulario refleja los campos nuevos, y la severidad aparece sólo en un defecto
- [ ] 4.6 El listado se puede separar por clase y por origen

## 5. La conversión

Es la pieza que las tres puertas comparten. Se construye una vez.

- [ ] 5.1 Servicio que convierte una entrada en trabajo dentro de un roadmap
- [ ] 5.2 Elegir proyecto existente o crear uno propio, decisión de quien convierte
- [ ] 5.3 Vínculo de ida y vuelta entre la entrada y el trabajo que produjo
- [ ] 5.4 Trasladar lo que corresponde: título, descripción, estimación, severidad, y la clase de trabajo si es un defecto
- [ ] 5.5 Que una entrada no se pueda convertir dos veces, y que el segundo intento lleve al trabajo existente
- [ ] 5.6 El estado de la entrada refleja que fue atendida sin dejar de ser el registro del pedido
- [ ] 5.7 Auditoría de la conversión
- [ ] 5.8 Pruebas: con proyecto, sin proyecto, doble conversión, y que el trabajo resultante quede marcado como no planificado

## 6. Superficie del MCP

- [ ] 6.1 Registrar una entrada desde el MCP, respetando los permisos que ya rigen
- [ ] 6.2 Convertir desde el MCP
- [ ] 6.3 Consultar qué proporción de un período no estaba planificada

## 7. Cierre

- [ ] 7.1 `openspec validate --specs --strict` en verde
- [ ] 7.2 Typecheck, lint y pruebas en verde
- [ ] 7.3 Recorrer los escenarios de las dos specs y anotar qué prueba cubre cada uno
- [ ] 7.4 Actualizar el manual de usuario: la sección de pedidos urgentes hoy describe un registro sin salida
