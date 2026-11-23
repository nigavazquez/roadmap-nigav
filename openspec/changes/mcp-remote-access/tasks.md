## 1. Decidir la credencial antes de escribir código

Las tres preguntas abiertas del diseño bloquean lo demás: la forma de la credencial
determina el modelo de datos, la pantalla de administración y la auditoría.

- [x] 1.1 Decidir si la credencial es por persona o compartida por squad, y dejar el motivo escrito en `design.md`
- [x] 1.2 Decidir dónde vive: guardada derivada en la base, y qué pasa con la credencial de alguien que queda inactivo
- [x] 1.3 Fijar un límite de volumen inicial holgado y configurable, por encima del uso de una persona y de un agente normal, para ajustarlo después con datos reales. El objetivo del límite no es precisión sino que un cliente en bucle no tire abajo la aplicación

## 2. Cerrar el alcance de lectura, antes de exponer nada

Va primero a propósito: son los huecos que hoy no importan porque nadie de afuera
alcanza el servidor, y que al exponerlo se vuelven fugas.

- [x] 2.1 `get_project` limita por squad y responde como si no existiera cuando está fuera de alcance
- [x] 2.2 `get_task` idem, resolviendo el squad por el proyecto de la tarea
- [x] 2.3 `list_key_results` — **la premisa era equivocada**: `KeyResult` no tiene squad ni tribu, son los OKR de la empresa. No hay por qué acotar, y conocer los objetivos no es una fuga. Lo que sí se acotó es el **conteo de demanda** de `key_result_coverage`, porque eso sí dice qué pidió cada tribu
- [x] 2.4 `list_wishlist` idem, incluyendo la consulta de cobertura
- [x] 2.5 Prueba de que pedir por identificador algo de otro squad no devuelve contenido, para las cuatro
- [x] 2.6 Prueba que recorra todas las herramientas de lectura y falle si alguna no aplica alcance, para que una nueva no se cuele

## 3. Identidad por llamada

- [x] 3.1 La resolución de identidad pasa a recibir el contexto de la llamada en vez de leer el entorno
- [x] 3.2 Camino remoto: la identidad sale de la sesión verificada
- [x] 3.3 Camino local: sigue saliendo de la configuración, sin cambios para quien lo usa hoy
- [x] 3.4 Los dos caminos terminan en la misma verificación contra la base — existe, activa, no es un registro sin reclamar
- [x] 3.5 La variable de identidad deja de tener efecto sobre el acceso remoto
- [x] 3.6 Pruebas de los dos caminos, y de que dos personas distintas dejan registrado su propio nombre
- [x] 3.7 Prueba de que alguien con permiso sólo de consulta recibe rechazo al intentar escribir

## 4. La decisión de correo viaja con la llamada

- [x] 4.1 Dejar de mutar el entorno del proceso al arrancar
- [x] 4.2 La preferencia de correo viaja con la llamada, con el mismo valor por omisión
- [x] 4.3 Prueba de que la elección de una persona no cambia el comportamiento de otra

## 5. La ruta

- [x] 5.1 Ruta que monta el servidor sobre el transporte HTTP que la librería ya trae
- [x] 5.2 Verificar la credencial antes de exponer la superficie: sin credencial válida no se listan las herramientas
- [x] 5.3 Resolver la identidad a partir de la credencial y pasarla al servidor
- [x] 5.4 Comprobar que las siete escrituras y las once lecturas responden por esta vía igual que por la local

## 6. Límite de volumen

- [x] 6.1 Contarlo por identidad y del lado del servidor
- [x] 6.2 Al rechazar, decir que es por volumen y cuándo reintentar
- [x] 6.3 Prueba de que el límite se sigue aplicando aunque el cliente insista

## 7. Administración de credenciales

- [x] 7.1 Generar y revocar la credencial desde la aplicación, según lo decidido en el grupo 1
- [x] 7.2 Mostrarla una sola vez, al generarla
- [x] 7.3 Registrar la generación y la revocación en la auditoría
- [x] 7.4 Sumar a la pantalla del servidor MCP cómo se configura un cliente contra la dirección remota

## 8. Cierre

- [x] 8.1 `openspec validate --specs --strict` en verde
- [x] 8.2 Typecheck, lint y pruebas en verde
- [x] 8.3 Recorrer los escenarios de la spec uno por uno y anotar qué prueba cubre cada uno
- [ ] 8.4 Probar con un cliente real las tres audiencias: consulta, desarrollo y conducción, comprobando que cada una puede exactamente lo que le corresponde
- [ ] 8.5 Mirar el tiempo de respuesta de la aplicación después de habilitarlo, que es el riesgo de compartir proceso
