// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callbackUrl, createState, publicUrl, verifyState } from "@/modules/google-chat/oauth-state";

describe("state firmado del consentimiento de Chat", () => {
  beforeEach(() => vi.stubEnv("AUTH_SECRET", "test-secret"));
  afterEach(() => vi.unstubAllEnvs());

  it("vale para la persona que lo pidió", () => {
    expect(verifyState(createState("u1"), "u1")).toBe(true);
  });

  it("no vale para otra persona", () => {
    expect(verifyState(createState("u1"), "u2")).toBe(false);
  });

  it("vence a los diez minutos", () => {
    const t0 = Date.now();
    const s = createState("u1", t0);
    expect(verifyState(s, "u1", t0 + 9 * 60_000)).toBe(true);
    expect(verifyState(s, "u1", t0 + 11 * 60_000)).toBe(false);
  });

  it("rechaza un state alterado", () => {
    const [, exp, nonce, sig] = createState("u1").split(".");
    expect(verifyState(`u2.${exp}.${nonce}.${sig}`, "u2")).toBe(false);
    expect(verifyState("basura", "u1")).toBe(false);
  });

  it("rechaza uno firmado con otro secreto", () => {
    const s = createState("u1");
    vi.stubEnv("AUTH_SECRET", "otro");
    expect(verifyState(s, "u1")).toBe(false);
  });

  it("las vueltas a la app usan la dirección pública, nunca la del contenedor", () => {
    // Detrás de Caddy el request dice http://localhost:3000; redirigir ahí manda
    // al navegador a su propia máquina. Pasó en producción.
    vi.stubEnv("AUTH_URL", "https://roadmap.example.com");
    expect(publicUrl("/settings?chat=connected#google-chat")).toBe(
      "https://roadmap.example.com/settings?chat=connected#google-chat"
    );
  });

  it("el redirect sale del entorno, no del request", () => {
    vi.stubEnv("AUTH_URL", "https://roadmap.example.com/");
    expect(callbackUrl()).toBe("https://roadmap.example.com/api/integrations/google-chat/callback");
  });
});

describe("state atado al flujo", () => {
  it("uno firmado para Chat no sirve en la vuelta de Gmail, ni al revés", () => {
    vi.stubEnv("AUTH_SECRET", "s");
    const chat = createState("u1");
    const gmail = createState("u1", Date.now(), "gmail");
    expect(verifyState(chat, "u1", Date.now(), "gmail")).toBe(false);
    expect(verifyState(gmail, "u1")).toBe(false);
    expect(verifyState(gmail, "u1", Date.now(), "gmail")).toBe(true);
    vi.unstubAllEnvs();
  });
});
