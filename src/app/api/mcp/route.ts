import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { TOOLS } from "@mcp/tools";
import { runWithIdentity } from "@mcp/identity";
import { checkRate, rateMax } from "@mcp/rate-limit";
import { recordUsage, requestedTools } from "@mcp/usage";
import { resolveCredential } from "@/modules/mcp-credentials/service";

/**
 * Servidor MCP alcanzable por red.
 *
 * Vive dentro de la aplicación y no como servicio aparte a propósito: así reusa
 * la conexión a la base, el despliegue y —sobre todo— la identidad. Un proceso
 * separado tendría que reimplementar la verificación, que es donde un error se
 * paga caro.
 *
 * Quien lo use no necesita el repositorio, ni instalar nada, ni alcanzar la base.
 */

// Node y no edge: el servidor habla con la base y usa el contexto asíncrono.
export const runtime = "nodejs";
// Cada llamada trae su propia identidad; no hay nada que cachear.
export const dynamic = "force-dynamic";

/** Credencial de la cabecera, en las dos formas que usan los clientes. */
function presentedCredential(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return req.headers.get("x-roadmap-mcp-token");
}

/**
 * Sin credencial válida no se responde nada, ni siquiera qué herramientas hay.
 * Enumerar la superficie ya es información.
 */
function unauthorized(): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Missing or invalid credential." },
      id: null,
    }),
    {
      status: 401,
      headers: {
        "content-type": "application/json",
        // Le dice al cliente cómo presentarla, sin revelar nada más.
        "www-authenticate": 'Bearer realm="roadmap-mcp"',
      },
    }
  );
}

function buildServer(): McpServer {
  const server = new McpServer(
    { name: "roadmap-it", version: "0.2.0" },
    {
      instructions:
        "Roadmaps, projects and tasks for Roadmap IT. Start with " +
        "whoami to learn which identity writes and which squad bounds " +
        "the reads. Ids are cuids: get them from the read tools " +
        "instead of building them. People are given by email.",
    }
  );
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: tool.readOnly },
      },
      async (args: unknown) => ({
        content: [
          { type: "text" as const, text: JSON.stringify(await tool.run(args), null, 2) },
        ],
      })
    );
  }
  return server;
}

/**
 * Rechazo por volumen. Dice que es por volumen y cuándo reintentar, en vez de
 * degradar en silencio: un asistente que recibe un error claro reintenta bien.
 */
function tooManyRequests(retryAfterSeconds: number): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32002,
        message: `Too many calls. Retry in ${retryAfterSeconds} segundos.`,
      },
      id: null,
    }),
    {
      status: 429,
      headers: {
        "content-type": "application/json",
        "retry-after": String(retryAfterSeconds),
      },
    }
  );
}

async function handle(req: Request): Promise<Response> {
  const identity = await resolveCredential(presentedCredential(req));
  if (!identity) return unauthorized();

  // Después de identificar y antes de trabajar: el límite es por identidad, así
  // que hace falta saber quién es, y no tiene sentido armar el servidor para
  // después rechazar.
  const rate = checkRate(identity.email);
  // Sobre una copia: el transporte necesita leer el cuerpo original.
  const body = req.method === "POST" ? await req.clone().json().catch(() => null) : null;
  recordUsage(identity.email, {
    allowed: rate.allowed,
    tools: requestedTools(body),
    max: rateMax(),
  });
  if (!rate.allowed) return tooManyRequests(rate.retryAfterSeconds ?? 60);

  /*
    Un servidor y un transporte por petición. Es más caro que compartirlos, y es
    lo correcto: compartirlos obligaría a que el estado de sesión del protocolo
    fuera común a todas las identidades, que es exactamente lo que este cambio
    viene a evitar.
  */
  const transport = new WebStandardStreamableHTTPServerTransport({
    // Sin sesión del protocolo: cada llamada trae su credencial.
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = buildServer();
  await server.connect(transport);

  try {
    // Todo lo que pase adentro ve esta identidad, incluidas las trece funciones
    // que preguntan quién opera.
    return await runWithIdentity({ email: identity.email }, () =>
      transport.handleRequest(req)
    );
  } finally {
    await transport.close().catch(() => {});
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
