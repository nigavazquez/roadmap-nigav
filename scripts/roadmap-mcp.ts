/**
 * Cliente del servidor MCP de Roadmap IT para cargas masivas.
 *
 * Escribe por la misma superficie que usaría un asistente llamando tool por
 * tool —mismas reglas de dominio, misma auditoría— pero con dos cosas que una
 * conversación no puede dar: se autolimita por debajo del techo del servidor
 * (240 llamadas por minuto por identidad, `DEFAULT_MAX` en `mcp/rate-limit.ts`) y deja un
 * registro de lo que creó.
 *
 * El ledger no es un lujo: la superficie MCP no expone `externalId`, así que no
 * hay upsert posible y una segunda corrida duplicaría todo. Es lo único que
 * hace la carga reanudable si se corta, y reversible si salió mal.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface LedgerEntry {
  key: string;
  kind: string;
  id: string;
  at: string;
}

export class Ledger {
  private rows: LedgerEntry[];
  constructor(private path: string) {
    this.rows = existsSync(path)
      ? (JSON.parse(readFileSync(path, "utf8")) as LedgerEntry[])
      : [];
  }
  has(key: string): boolean {
    return this.rows.some((r) => r.key === key);
  }
  get(key: string): string | undefined {
    return this.rows.find((r) => r.key === key)?.id;
  }
  /**
   * Escribe en cada registro: si el proceso muere, lo anotado ya está.
   *
   * Archivo temporal y `rename`, que es atómico en el mismo volumen: un corte
   * en mitad de la escritura deja el ledger anterior entero en vez de un JSON
   * truncado, que sería ilegible justo cuando hace falta para reanudar.
   *
   * Crea el directorio antes de escribir. Los cargadores apuntan a un
   * ledger relativo al cwd, y ese directorio lo creaba otro script: en una
   * máquina que nunca lo corrió —o corriendo desde otro cwd— el primer `create_project` ya había escrito **en el servidor** y esta
   * línea tiraba ENOENT, perdiendo el id que el ledger existe para guardar. Es
   * el único archivo del sistema cuya pérdida no se puede recuperar, así que
   * no puede depender de que otro script haya pasado antes.
   */
  record(key: string, kind: string, id: string): void {
    this.rows.push({ key, kind, id, at: new Date().toISOString() });
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(this.rows, null, 2)}\n`);
    renameSync(tmp, this.path);
  }
  entries(): LedgerEntry[] {
    return [...this.rows];
  }
}

/** Ventana deslizante de llamadas, para no chocar el techo del servidor. */
export class Throttle {
  private hits: number[] = [];
  constructor(private maxPerMinute: number) {}

  /** Momento en que habría lugar para una llamada más. */
  nextSlot(now = Date.now()): number {
    const vivos = this.hits.filter((t) => now - t < 60_000);
    if (vivos.length < this.maxPerMinute) return now;
    return vivos[vivos.length - this.maxPerMinute] + 60_001;
  }

  async wait(now = Date.now()): Promise<void> {
    const slot = this.nextSlot(now);
    if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
    this.hits.push(Math.max(slot, now));
  }
}

export interface RoadmapClient {
  call<T>(tool: string, args: Record<string, unknown>): Promise<T>;
}

/** Credencial del servidor `roadmap`, tal como la dejó `claude mcp add-json`. */
export function readToken(claudeJsonPath = join(homedir(), ".claude.json")): string {
  const cfg = JSON.parse(readFileSync(claudeJsonPath, "utf8")) as {
    mcpServers?: Record<string, { headers?: Record<string, string> }>;
  };
  const header = cfg.mcpServers?.roadmap?.headers?.Authorization;
  if (!header) {
    throw new Error(
      `No encontré la credencial del servidor 'roadmap' en ${claudeJsonPath}. Agregalo con 'claude mcp add-json'.`,
    );
  }
  return header.replace(/^Bearer\s+/i, "").trim();
}

const MAX_REINTENTOS = 3;

/**
 * Cliente del endpoint. `fetch` y no el SDK: el servidor corre sin sesión de
 * protocolo y arma un `McpServer` nuevo por request, así que el `initialize`
 * del SDK y el `callTool` siguiente caerían en instancias distintas. Un
 * `tools/call` suelto responde 200, verificado contra producción.
 */
export function connect(
  url: string,
  token: string,
  opts: {
    fetchImpl?: typeof fetch;
    sleep?: (ms: number) => Promise<void>;
    maxPerMinute?: number;
  } = {},
): RoadmapClient {
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  // 100, bien por debajo del techo: el margen deja pasar las lecturas de verificación sin que
  // la carga se quede sin presupuesto.
  const throttle = new Throttle(opts.maxPerMinute ?? 100);
  let secuencia = 0;

  return {
    async call<T>(tool: string, args: Record<string, unknown>): Promise<T> {
      for (let intento = 0; ; intento++) {
        await throttle.wait();
        const res = await doFetch(url, {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: ++secuencia,
            method: "tools/call",
            params: { name: tool, arguments: args },
          }),
        });

        // La autolimitación propia deja esto en teoría inalcanzable; está por
        // si el presupuesto se comparte con otra sesión usando la misma
        // credencial.
        if (res.status === 429) {
          if (intento >= MAX_REINTENTOS) {
            throw new Error(`${tool}: el servidor sigue devolviendo 429 tras ${MAX_REINTENTOS} reintentos.`);
          }
          await sleep(Number(res.headers.get("retry-after") ?? 60) * 1000);
          continue;
        }
        if (!res.ok) throw new Error(`${tool}: HTTP ${res.status} ${await res.text()}`);

        const body = (await res.json()) as {
          error?: { message?: string };
          result?: { content?: { type: string; text?: string }[]; isError?: boolean };
        };
        // `error` de nivel JSON-RPC: fallo de protocolo (credencial ausente o
        // inválida, límite de tasa, el transporte mismo).
        if (body.error) throw new Error(`${tool}: ${body.error.message ?? "error del servidor"}`);

        const texto = body.result?.content?.find((c) => c.type === "text")?.text;
        if (texto === undefined) throw new Error(`${tool}: la respuesta no trae contenido de texto.`);
        // `result.isError`: fallo de dominio —la tool corrió y el error es
        // el mensaje que lanzó el código de negocio, p. ej. `userIdByEmail`
        // en `mcp/tools.ts` con "No existe el usuario <email>.". Confirmado
        // contra producción con un `get_project` de solo lectura sobre un id
        // inexistente: HTTP 200, `result.isError: true`, mensaje en
        // `content[0].text` — `route.ts` no envuelve `tool.run()` en
        // `try/catch` (a diferencia de `mcp/server.ts`), así que esta forma
        // no se podía inferir leyendo el código.
        if (body.result?.isError) throw new Error(`${tool}: ${texto}`);
        return JSON.parse(texto) as T;
      }
    },
  };
}

/**
 * Los dos prerrequisitos que se hacen por fuera del cargador. Falla antes de
 * escribir: descubrir a la tarea 40 que el roadmap seguía trimestral obliga a
 * limpiar 40 altas a mano.
 */
export async function preflight(client: RoadmapClient, roadmapId: string): Promise<void> {
  const yo = await client.call<{ email: string; role: string }>("whoami", {});
  if (yo.role !== "ADMIN") {
    throw new Error(`${yo.email} tiene rol ${yo.role}; create_project exige ADMIN.`);
  }

  const { roadmaps } = await client.call<{
    roadmaps: { id: string; startDate: string | null; endDate: string | null }[];
  }>("list_roadmaps", {});
  const destino = roadmaps.find((r) => r.id === roadmapId);
  if (!destino) throw new Error(`El roadmap ${roadmapId} no está entre los visibles.`);
  if (destino.startDate !== "2026-07-01" || destino.endDate !== "2026-12-31") {
    throw new Error(
      `El roadmap tiene período ${destino.startDate} → ${destino.endDate}. ` +
        "Pasalo a semestral (Jul–Dic 2026) antes de cargar.",
    );
  }
}
