import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDevLoginEnabled, DEV_LOGIN_PROVIDER_ID } from "../../src/lib/auth/config";

/**
 * El ingreso local saltea Google. Lo único que lo separa de ser un agujero es
 * la guarda, así que se prueba que se apague sola en todas las formas en que
 * puede quedar mal configurada: la variable prendida en un servidor, la
 * variable con cualquier otro valor, o directamente ausente.
 */
describe("guarda del ingreso local", () => {
  function setEnv(nodeEnv: string, allow: string | undefined) {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("ALLOW_DEV_LOGIN", allow);
  }

  beforeEach(() => setEnv("development", undefined));
  afterEach(() => vi.unstubAllEnvs());

  it("está apagado si no se prendió a mano, aun en desarrollo", () => {
    expect(isDevLoginEnabled()).toBe(false);
  });

  it("se prende sólo con las dos condiciones", () => {
    setEnv("development", "true");
    expect(isDevLoginEnabled()).toBe(true);
  });

  it("no se prende en producción, aunque la variable esté en true", () => {
    setEnv("production", "true");
    expect(isDevLoginEnabled()).toBe(false);
  });

  it("no se prende con valores parecidos a true", () => {
    for (const value of ["TRUE", "1", "yes", "si", ""]) {
      setEnv("development", value);
      expect(isDevLoginEnabled(), `valor ${JSON.stringify(value)}`).toBe(false);
    }
  });

  /*
    La guarda pregunta por "no es producción", no por "es desarrollo". Queda
    documentado que en `test` también se prende: ahí no hay servidor escuchando
    y sirve para poder probar el camino, pero si algún día se corren tests
    contra una instancia levantada, esto es lo que habría que apretar.
  */
  it("en test se prende, porque la guarda pregunta por 'no es producción'", () => {
    setEnv("test", "true");
    expect(isDevLoginEnabled()).toBe(true);
  });

  it("el id del proveedor no se confunde con el de Google", () => {
    expect(DEV_LOGIN_PROVIDER_ID).not.toBe("google");
  });
});
