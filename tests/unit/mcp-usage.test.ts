/**
 * Medición del volumen del servidor MCP.
 *
 * Reloj inyectado y salida capturada: lo que se prueba es qué línea queda en el
 * log, no que se haya llamado a console.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { recordUsage, requestedTools, resetUsage } from "@mcp/usage";

const T0 = 1_800_000_000_000 - (1_800_000_000_000 % 60_000);
let lineas: string[];

beforeEach(() => {
  lineas = [];
  resetUsage((l) => lineas.push(l));
});

function llamadas(n: number, desde: number, opts: { allowed?: boolean; tool?: string } = {}) {
  for (let i = 0; i < n; i++) {
    recordUsage(
      "a@x.com",
      { allowed: opts.allowed ?? true, tools: [opts.tool ?? "get_task"], max: 120 },
      desde + i
    );
  }
}

describe("medición del volumen", () => {
  it("escribe el minuto al cerrarse, con permitidas, rechazadas y herramientas", () => {
    llamadas(100, T0, { tool: "get_task" });
    llamadas(20, T0 + 200, { tool: "list_tasks" });
    llamadas(7, T0 + 300, { allowed: false });
    expect(lineas).toEqual([]);

    llamadas(1, T0 + 60_000);
    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toContain("a@x.com");
    expect(lineas[0]).toContain(`minuto=${new Date(T0).toISOString()}`);
    expect(lineas[0]).toContain("permitidas=120 rechazadas=7 limite=120");
    expect(lineas[0]).toContain("herramientas=get_task:107,list_tasks:20");
  });

  it("no escribe los minutos de uso humano", () => {
    llamadas(10, T0);
    llamadas(1, T0 + 60_000);
    expect(lineas).toEqual([]);
  });

  it("un solo rechazo alcanza para que el minuto se escriba", () => {
    llamadas(1, T0, { allowed: false });
    llamadas(1, T0 + 60_000);
    expect(lineas[0]).toContain("permitidas=0 rechazadas=1");
  });

  it("cada identidad tiene su propio minuto", () => {
    llamadas(40, T0);
    recordUsage("b@x.com", { allowed: true, tools: [], max: 120 }, T0 + 60_000);
    expect(lineas).toEqual([]);
  });
});

describe("qué pide la petición", () => {
  it("nombra la herramienta en tools/call y el método en el resto", () => {
    expect(
      requestedTools([
        { method: "tools/call", params: { name: "board" } },
        { method: "initialize" },
      ])
    ).toEqual(["board", "initialize"]);
  });

  it("un cuerpo ilegible no pide nada", () => {
    expect(requestedTools(null)).toEqual([]);
    expect(requestedTools("x")).toEqual([]);
  });
});
