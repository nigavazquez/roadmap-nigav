import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Ledger, Throttle, connect, preflight, readToken } from "../../scripts/roadmap-mcp";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ledger-"));
  return () => rmSync(dir, { recursive: true, force: true });
});

describe("Ledger", () => {
  it("recuerda lo creado entre instancias, para poder reanudar", () => {
    const path = join(dir, "load.json");
    new Ledger(path).record("task:Enrichment V1", "task", "cmt123");
    const reabierto = new Ledger(path);
    expect(reabierto.has("task:Enrichment V1")).toBe(true);
    expect(reabierto.get("task:Enrichment V1")).toBe("cmt123");
  });

  it("una clave nueva no está registrada", () => {
    expect(new Ledger(join(dir, "load.json")).has("task:otra")).toBe(false);
  });

  /**
   * El caso que perdía ids: los cargadores escriben en un directorio
   * que creaba otro script. En una máquina que nunca lo corrió, el `create_project` ya
   * había escrito en el servidor cuando el ledger tiraba ENOENT — y el id del
   * proyecto recién creado no queda anotado en ningún otro lado.
   */
  it("crea el directorio si no está, en vez de perder el id ya creado", () => {
    const path = join(dir, "nunca-existio", "roadmap-load.json");
    new Ledger(path).record("project:Order to cash", "project", "cmtOTC");
    expect(new Ledger(path).get("project:Order to cash")).toBe("cmtOTC");
  });

  it("guarda el tipo y el momento de cada entrada, para poder revertir", () => {
    const l = new Ledger(join(dir, "load.json"));
    l.record("project:OMS", "project", "cmtP");
    expect(l.entries()).toEqual([
      expect.objectContaining({ key: "project:OMS", kind: "project", id: "cmtP" }),
    ]);
    expect(l.entries()[0].at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("Throttle", () => {
  it("no espera mientras haya presupuesto en la ventana", async () => {
    const t = new Throttle(120);
    for (let i = 0; i < 120; i++) await t.wait(1_000);
    // la 121 tendría que esperar; con reloj inyectado se verifica sin dormir
    expect(t.nextSlot(1_000)).toBeGreaterThan(1_000);
  });

  it("libera presupuesto cuando la ventana pasa", async () => {
    const t = new Throttle(2);
    await t.wait(0);
    await t.wait(0);
    expect(t.nextSlot(0)).toBeGreaterThan(0);
    expect(t.nextSlot(60_001)).toBe(60_001);
  });
});

/** Respuesta con la forma real del endpoint: el resultado es JSON dentro de texto. */
const ok = (payload: unknown) =>
  new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      result: { content: [{ type: "text", text: JSON.stringify(payload) }] },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

const cliente = (fetchImpl: unknown, sleep = async () => {}) =>
  connect("https://roadmap.test/api/mcp", "tok", {
    fetchImpl: fetchImpl as typeof fetch,
    sleep,
    maxPerMinute: 10_000,
  });

describe("connect", () => {
  it("manda un tools/call con el bearer y desanida el JSON del texto", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok({ id: "cuid1", name: "OMS" }));
    await expect(cliente(fetchImpl).call("create_project", { name: "OMS" })).resolves.toEqual({
      id: "cuid1",
      name: "OMS",
    });

    const [, init] = fetchImpl.mock.calls[0]!;
    expect(JSON.parse(String(init.body))).toMatchObject({
      method: "tools/call",
      params: { name: "create_project", arguments: { name: "OMS" } },
    });
    expect(init.headers.authorization).toBe("Bearer tok");
  });

  /**
   * Dos formas distintas de fallar, y el cliente tiene que traducir ambas a
   * una excepción legible:
   *
   * - Un `error` de nivel JSON-RPC (este test) es un fallo de protocolo:
   *   credencial ausente o inválida, límite de tasa, el propio transporte.
   * - `result.isError: true` (el test siguiente) es un fallo de dominio: la
   *   tool corrió y el error es el mensaje que lanzó el código de negocio.
   *
   * `src/app/api/mcp/route.ts` no envuelve `tool.run()` en `try/catch` —a
   * diferencia de `mcp/server.ts`, que sí lo hace y lo dice en un comentario—
   * así que cuál de las dos formas usa un error de dominio no se podía
   * inferir leyendo el código: se confirmó pidiéndole a producción un
   * `get_project` con un id inexistente (solo lectura). La respuesta real
   * fue HTTP 200 con `result.isError: true` y el mensaje en
   * `content[0].text` — la forma que fija el test siguiente.
   */
  it("un error de protocolo (JSON-RPC error) se convierte en excepción con su mensaje", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32603, message: "No existe el usuario x@y.com." },
        }),
        { status: 200 },
      ),
    );
    await expect(cliente(fetchImpl).call("create_task", {})).rejects.toThrow(/No existe el usuario/);
  });

  /**
   * Forma real de un error de dominio, capturada contra producción con un
   * `get_project` de solo lectura sobre un id inexistente:
   *
   *   HTTP 200
   *   {"result":{"content":[{"type":"text","text":"El proyecto no existe."}],"isError":true},"jsonrpc":"2.0","id":1}
   *
   * Esta es la forma que toma en la carga real el error esperable:
   * `No existe el usuario <email>.`, que lanza `userIdByEmail` en
   * `mcp/tools.ts` cuando falta alguien del padrón. Tiene que llegar entero
   * a la consola del operador, y viaja por esta rama —`result.isError`—, no
   * por el `error` de nivel JSON-RPC del test anterior.
   */
  it("un error de dominio (result.isError) se convierte en excepción con el mensaje de negocio", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          result: { content: [{ type: "text", text: "El proyecto no existe." }], isError: true },
          jsonrpc: "2.0",
          id: 1,
        }),
        { status: 200 },
      ),
    );
    await expect(cliente(fetchImpl).call("get_project", { id: "no-existe" })).rejects.toThrow(
      "El proyecto no existe.",
    );
  });

  it("reintenta ante un 429 respetando retry-after", async () => {
    const dormido: number[] = [];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "3" } }))
      .mockResolvedValueOnce(ok({ ok: true }));
    const c = cliente(fetchImpl, async (ms?: number) => void dormido.push(ms ?? 0));

    await expect(c.call("whoami", {})).resolves.toEqual({ ok: true });
    expect(dormido).toContain(3000);
  });

  it("no reintenta para siempre", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("{}", { status: 429 }));
    await expect(cliente(fetchImpl).call("whoami", {})).rejects.toThrow(/429/);
    expect(fetchImpl).toHaveBeenCalledTimes(4); // el intento y tres reintentos
  });
});

describe("preflight", () => {
  it("pasa cuando la identidad es ADMIN y el roadmap ya es semestral", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce({ email: "ana@example.com", role: "ADMIN" })
      .mockResolvedValueOnce({
        roadmaps: [{ id: "r1", startDate: "2026-07-01", endDate: "2026-12-31" }],
      });
    await expect(preflight({ call }, "r1")).resolves.toBeUndefined();
  });

  it("aborta si el roadmap sigue siendo trimestral: el prerrequisito no se hizo", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce({ email: "n@d.com", role: "ADMIN" })
      .mockResolvedValueOnce({
        roadmaps: [{ id: "r1", startDate: "2026-07-01", endDate: "2026-09-30" }],
      });
    await expect(preflight({ call }, "r1")).rejects.toThrow(/semestral|per[ií]odo/i);
  });

  it("aborta si quien opera no es ADMIN: create_project lo exige", async () => {
    const call = vi.fn().mockResolvedValueOnce({ email: "n@d.com", role: "MEMBER" });
    await expect(preflight({ call }, "r1")).rejects.toThrow(/ADMIN/);
  });
});

describe("readToken", () => {
  it("saca la credencial del servidor roadmap y le quita el Bearer", () => {
    const ruta = join(dir, "claude.json");
    writeFileSync(
      ruta,
      JSON.stringify({ mcpServers: { roadmap: { headers: { Authorization: "Bearer roadmap_mcp_xyz" } } } }),
    );
    expect(readToken(ruta)).toBe("roadmap_mcp_xyz");
  });

  it("falla claro si no está configurado, en vez de llamar sin credencial", () => {
    const ruta = join(dir, "vacio.json");
    writeFileSync(ruta, JSON.stringify({ mcpServers: {} }));
    expect(() => readToken(ruta)).toThrow(/roadmap/i);
  });
});
