## Why

Con un solo eje de permiso, el rol pasa a ser el dato que decide todo. Y no hay
de dónde derivarlo: al migrar, nadie queda como Technical Lead porque
`Squad.leadId` está vacío. Hasta que alguien reparta los roles a mano, ningún
squad puede abrir un roadmap.

Ese reparto sólo se puede hacer desde `/admin/users`, una pantalla a la vez. El
servidor MCP —que es como se opera esta herramienta en el día a día— no tiene
ninguna herramienta que toque personas: sus 27 herramientas son todas sobre el
trabajo. Así que el momento en que el modelo de roles más se usa es justamente el
único que queda fuera del asistente.

Hay además un motivo que sobrevive al despliegue: el padrón se mueve. Entra
gente, cambia de squad, alguien empieza a conducir. Que eso exija abrir una
pantalla mientras todo lo demás se hace conversando es la clase de fricción que
termina en "después lo cargo".

## What Changes

- Tres herramientas nuevas en el servidor MCP:
  - `list_people`: quiénes son, con su rol y su squad.
  - `set_person_role`: cambia el rol global de alguien.
  - `set_person_squad`: cambia su squad, que es lo que define su alcance.
- Las tres identifican a la persona **por correo**, como el resto de la
  superficie, y las dos de escritura **exigen que quien opera sea Administrador**
  —la misma regla que en la aplicación, resuelta por el mismo camino—.
- Cada cambio queda auditado a nombre de quien lo hizo, igual que si se hubiera
  hecho desde la pantalla.
- Ninguna de las tres da de alta ni da de baja personas. El alta pide un correo
  del dominio y la baja arrastra el trabajo de alguien; las dos son decisiones
  que merecen la pantalla que ya tienen.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `mcp-server`: el requisito de superficie acotada deja de decir que el servidor
  sólo toca el trabajo. Suma la administración del padrón —rol y squad—, y
  explicita que el alta y la baja de personas quedan afuera.

## Impact

- `mcp/tools.ts`: tres herramientas nuevas.
- Se apoyan en lo que ya existe: `setUserRole` y `setUserSquad`
  (`src/modules/users/service.ts`), que ya validan y auditan.
- `openspec/specs/mcp-server/spec.md`.
- `docs/mcp.md`.
- Depende de `roles-globales-technical-lead`: sin los roles nuevos, esto no
  tiene qué repartir.
