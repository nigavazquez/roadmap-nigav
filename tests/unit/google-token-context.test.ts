// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  KMS simulado con la regla que importa: descifra sólo con el mismo contexto
  con el que se cifró. Lo que se prueba es qué contexto arma Roadmap IT.
*/
const kms = vi.hoisted(() => ({ contexts: [] as Record<string, string>[] }));

vi.mock("@aws-sdk/client-kms", () => {
  class EncryptCommand {
    constructor(public input: { Plaintext: Uint8Array; EncryptionContext: Record<string, string> }) {}
  }
  class DecryptCommand {
    constructor(public input: { CiphertextBlob: Uint8Array; EncryptionContext: Record<string, string> }) {}
  }
  class KMSClient {
    async send(cmd: EncryptCommand | DecryptCommand) {
      const ctx = JSON.stringify(cmd.input.EncryptionContext, Object.keys(cmd.input.EncryptionContext).sort());
      kms.contexts.push(cmd.input.EncryptionContext);
      if (cmd instanceof EncryptCommand) {
        const plain = Buffer.from(cmd.input.Plaintext).toString("utf8");
        return { CiphertextBlob: Buffer.from(JSON.stringify({ ctx, plain })) };
      }
      const blob = JSON.parse(Buffer.from(cmd.input.CiphertextBlob).toString("utf8"));
      if (blob.ctx !== ctx) throw new Error("InvalidCiphertextException");
      return { Plaintext: Buffer.from(blob.plain) };
    }
  }
  return { KMSClient, EncryptCommand, DecryptCommand };
});

const { encryptToken, decryptToken } = await import("@/modules/google-chat/crypto");

describe("contexto de cifrado de los permisos de Google", () => {
  beforeEach(() => {
    vi.stubEnv("ROADMAP_CHAT_KMS_KEY_ID", "alias/test");
    kms.contexts.length = 0;
  });

  it("Chat sigue cifrando sólo con la persona", async () => {
    await encryptToken("u1", "rt");
    expect(kms.contexts[0]).toEqual({ userId: "u1" });
  });

  it("un permiso de Gmail no se descifra como si fuera de Chat", async () => {
    const cipher = await encryptToken("u1", "rt-gmail", { source: "gmail" });
    await expect(decryptToken("u1", cipher, { source: "gmail" })).resolves.toBe("rt-gmail");
    await expect(decryptToken("u1", cipher)).rejects.toThrow();
  });

  it("ni como si fuera de otra persona", async () => {
    const cipher = await encryptToken("u1", "rt-gmail", { source: "gmail" });
    await expect(decryptToken("u2", cipher, { source: "gmail" })).rejects.toThrow();
  });

  it("el contexto adicional no puede pisar a la persona", async () => {
    await encryptToken("u1", "rt", { userId: "u2", source: "gmail" });
    expect(kms.contexts[0]).toEqual({ userId: "u1", source: "gmail" });
  });
});
