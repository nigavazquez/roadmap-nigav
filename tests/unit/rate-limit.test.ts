import { beforeEach, describe, expect, it } from "vitest";
import { checkRate, resetRateLimit } from "@/lib/rate-limit";

const config = { max: 3, windowMs: 1000 };

beforeEach(() => resetRateLimit());

describe("checkRate", () => {
  it("deja pasar hasta el tope y después corta", () => {
    for (let i = 0; i < 3; i++) {
      expect(checkRate("a", config, 0).allowed).toBe(true);
    }
    const cortado = checkRate("a", config, 0);
    expect(cortado.allowed).toBe(false);
    expect(cortado.retryAfterSeconds).toBe(1);
  });

  it("insistir no alarga el castigo", () => {
    // Una llamada rechazada no se registra: si contara, quien insiste se
    // castigaría a sí mismo extendiendo la ventana para siempre.
    for (let i = 0; i < 5; i++) checkRate("b", config, 0);
    expect(checkRate("b", config, 1001).allowed).toBe(true);
  });

  it("cada identidad tiene su propio presupuesto", () => {
    for (let i = 0; i < 3; i++) checkRate("mcp:pablo", config, 0);
    expect(checkRate("mcp:pablo", config, 0).allowed).toBe(false);
    // El prefijo es lo que separa las descargas de las llamadas del asistente.
    expect(checkRate("export:pablo", config, 0).allowed).toBe(true);
  });

  it("la ventana corre: al vencer, vuelve a haber lugar", () => {
    checkRate("c", config, 0);
    checkRate("c", config, 500);
    checkRate("c", config, 900);
    expect(checkRate("c", config, 950).allowed).toBe(false);
    // A los 1001 la primera ya no cuenta.
    expect(checkRate("c", config, 1001).allowed).toBe(true);
  });
});
