## Why

El servidor MCP puede crear tareas pero no dónde ponerlas. No expone
`create_project` ni `create_phase`, y toda tarea de primer nivel necesita una
fase, así que el asistente se queda a mitad de camino: hay que abrir la
aplicación, armar el proyecto y sus fases a mano, y recién entonces volver.

Aparece al migrar trabajo de verdad, que es cuando el contenedor todavía no
existe. Y no es un caso de borde: es el primer paso de todo trabajo nuevo.

## What Changes

- **El MCP puede crear un proyecto dentro de un roadmap** y **fases dentro de un
  proyecto**, que es lo que faltaba para que el ciclo cierre sin la interfaz.
- La autorización y la validación son **las mismas que usa el formulario**: el
  mismo permiso, el mismo esquema. Una herramienta que autorizara por su cuenta
  sería una segunda política de acceso que se despega de la primera.
- Un roadmap fuera del alcance de quien pregunta se responde **como inexistente**,
  igual que en las lecturas.

Sin cambios en las tareas, los sprints, la capacidad ni la wishlist. Sigue sin
haber ninguna operación de borrado.

## Capabilities

### Modified Capabilities

- `mcp-server`: la superficie promete lectura y edición del trabajo, pero no que
  alcance para crearlo de punta a punta. Se completa.

## Impact

- **Base de datos:** ninguna. Se usan los servicios que ya existen.
- **Código:** dos herramientas nuevas en `mcp/tools.ts`. La pantalla de
  administración las documenta sola, porque deriva la lista del código.
- **Riesgo:** que la superficie de escritura crezca sin que se note. Se acota
  usando los permisos existentes y sin agregar ninguno.
