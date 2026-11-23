/**
 * Límite de volumen del servidor MCP.
 *
 * Se prueba con el reloj inyectado en vez de esperar: una prueba que duerme un
 * minuto no la corre nadie.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { checkRate, resetRateLimit } from "@mcp/rate-limit";

const T0 = 1_000_000;

beforeEach(() => {
  resetRateLimit();
  process.env.ROADMAP_MCP_RATE_MAX = "5";
  process.env.ROADMAP_MCP_RATE_WINDOW_MS = "60000";
});

describe("límite de volumen", () => {
  it("deja pasar hasta el máximo", () => {
    for (let i = 0; i < 5; i++) {
      expect(checkRate("a@x.com", T0 + i).allowed, `llamada ${i + 1}`).toBe(true);
    }
  });

  it("rechaza la que se pasa, diciendo cuándo reintentar", () => {
    for (let i = 0; i < 5; i++) checkRate("a@x.com", T0 + i);
    const v = checkRate("a@x.com", T0 + 6);
    expect(v.allowed).toBe(false);
    expect(v.retryAfterSeconds).toBeGreaterThan(0);
    expect(v.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("el límite es por identidad: uno no consume el del otro", () => {
    for (let i = 0; i < 5; i++) checkRate("a@x.com", T0 + i);
    expect(checkRate("b@x.com", T0 + 6).allowed).toBe(true);
  });

  it("insistir no extiende el castigo", () => {
    /*
      Una llamada rechazada no se cuenta. Si contara, un cliente que insiste se
      castigaría a sí mismo corriendo la ventana para siempre, y lo que se quiere
      es que espere y vuelva.
    */
    for (let i = 0; i < 5; i++) checkRate("a@x.com", T0 + i);
    for (let i = 0; i < 50; i++) checkRate("a@x.com", T0 + 100 + i);
    // Pasada la ventana desde las ORIGINALES, vuelve a pasar.
    expect(checkRate("a@x.com", T0 + 60_001).allowed).toBe(true);
  });

  it("el límite se sigue aplicando aunque el cliente ignore el rechazo", () => {
    for (let i = 0; i < 5; i++) checkRate("a@x.com", T0 + i);
    for (let i = 0; i < 20; i++) {
      expect(checkRate("a@x.com", T0 + 10 + i).allowed, `insistencia ${i}`).toBe(false);
    }
  });

  it("la ventana corre: al vencer se libera", () => {
    for (let i = 0; i < 5; i++) checkRate("a@x.com", T0 + i);
    expect(checkRate("a@x.com", T0 + 59_000).allowed).toBe(false);
    expect(checkRate("a@x.com", T0 + 61_000).allowed).toBe(true);
  });

  it("informa cuántas quedan", () => {
    expect(checkRate("a@x.com", T0).remaining).toBe(4);
    expect(checkRate("a@x.com", T0 + 1).remaining).toBe(3);
  });
});
