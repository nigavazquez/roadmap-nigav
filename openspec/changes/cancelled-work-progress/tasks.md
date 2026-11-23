## 1. El cálculo

- [x] 1.1 El avance de un proyecto se deriva sólo de las tareas vivas
- [x] 1.2 Las fechas derivadas tampoco cuentan lo cancelado
- [x] 1.3 El avance de un roadmap no cuenta los proyectos cancelados
- [x] 1.4 La tarea cancelada conserva su propio avance
- [x] 1.5 Las horas estimadas y el conteo de tareas tampoco cuentan lo cancelado
- [x] 1.6 Las horas gastadas sí: ese tiempo se gastó, lo hayan cancelado después o no

## 2. Los datos ya guardados

El avance se guarda, no se calcula al leerlo: arreglar la fórmula no alcanza.

- [x] 2.1 Recálculo disponible desde Configuración, no como script
- [x] 2.2 Idempotente y respetando el avance puesto a mano
- [x] 2.3 Verificado con una prueba que simula lo que dejó la fórmula vieja
- [x] 2.4 Correrlo en producción: hay cuatro proyectos con valores congelados

**El script no servía.** Se escribió primero como `scripts/recompute-progress.ts`,
y la imagen de producción sólo lleva la salida de Next, el esquema y
`node_modules`: no hay forma de correrlo donde hace falta. Se reemplazó por una
acción en Configuración, que además queda a mano para la próxima vez que cambie
una fórmula.

## 3. Pruebas

- [x] 3.1 Todo lo vivo terminado llega al cien por ciento
- [x] 3.2 El promedio se calcula sobre lo vivo
- [x] 3.3 La cancelada conserva su avance
- [x] 3.4 Una cancelada no estira la fecha fin del proyecto
- [x] 3.5 Todo cancelado da cero
- [x] 3.6 Verificar que las pruebas fallen sin el arreglo — cuatro de cinco fallan
- [x] 3.7 Pruebas de las horas, verificadas igual — las cuatro fallan sin el arreglo

## 4. Cierre

- [x] 4.1 `openspec validate --specs --strict` en verde
- [x] 4.2 Typecheck, lint y pruebas en verde
