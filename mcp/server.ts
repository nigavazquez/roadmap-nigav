/**
 * Servidor MCP de Roadmap IT.
 *
 * Expone la gestión de proyectos y tareas como tools para que Claude opere la
 * app. Habla con el dominio a través de `src/modules/*`, **no** contra la base:
 * así hereda cada regla que ya existe —toda tarea de primer nivel necesita
 * fase, las subtareas son el último nivel y no pasan de 8, el sprint sale de la
 * fecha fin salvo que esté fijado, las fechas reales las sella el cambio de
 * estado— y cada escritura queda en el `ActivityLog` a nombre de una persona.
 * Un servidor que hiciera SQL directo podría crear en dos líneas los datos
 * inconsistentes que la app impide.
 *
 * Uso:
 *   ROADMAP_MCP_USER=alguien@example.com npm run mcp
 */
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { TOOLS } from "./tools";
import { silenceEmailsUnlessAsked } from "./context";

/*
  En transporte stdio, stdout **es** el canal del protocolo: cualquier línea
  suelta ahí rompe la sesión. Se desvía console.log a stderr como red de
  seguridad, porque el ruido puede venir de una dependencia y no de este código.
*/
console.log = (...args: unknown[]) => console.error(...args);

const server = new McpServer(
  { name: "roadmap-it", version: "0.1.0" },
  {
    instructions:
      "Gestión de roadmaps, proyectos y tareas de Roadmap IT. Empezá por " +
      "whoami para saber con qué identidad se escribe, y por list_projects o " +
      "board para ubicarte. Los ids son cuids: obtenelos de las tools de " +
      "lectura en vez de construirlos. Las personas se indican por email.",
  }
);

for (const tool of TOOLS) {
  server.registerTool(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.input,
      annotations: {
        readOnlyHint: tool.readOnly,
        // Nada de lo que exponemos borra: `set_task_status` y `update_task`
        // modifican, y el borrado de tareas queda deliberadamente afuera.
        destructiveHint: false,
        idempotentHint: tool.readOnly,
      },
    },
    async (args: unknown) => {
      try {
        const result = await tool.run(args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (error) {
        // El mensaje vuelve como error de tool y no como excepción de
        // transporte: el agente puede leerlo y corregir la llamada.
        const message =
          error instanceof Error
            ? error.message
            : // No todo lo que se lanza hereda de Error —los ZodError de esta
              // versión, sin ir más lejos—: mejor mostrar algo que nada.
              String(error);
        return {
          isError: true,
          content: [{ type: "text" as const, text: message }],
        };
      }
    }
  );
}

async function main() {
  const silenced = silenceEmailsUnlessAsked();
  console.error(
    `roadmap-it MCP · ${TOOLS.length} tools · actor=${process.env.ROADMAP_MCP_USER ?? "(sin definir)"} · mails=${silenced ? "apagados" : "ENCENDIDOS"}`
  );
  await server.connect(new StdioServerTransport());
}

main().catch((error) => {
  console.error("No se pudo iniciar el servidor MCP:", error);
  process.exit(1);
});
