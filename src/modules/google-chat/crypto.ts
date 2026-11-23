import "server-only";
import { DecryptCommand, EncryptCommand, KMSClient } from "@aws-sdk/client-kms";

/**
 * Cifrado del permiso de Google Chat de una persona.
 *
 * Con KMS y no con una clave en el `.env`: sería una credencial fija más, y
 * quien leyera el `.env` descifraría todo. La llave no sale de AWS; la
 * aplicación usa el rol de la instancia.
 *
 * El contexto de cifrado lleva el id de la persona. Así un permiso cifrado que
 * se copie a la fila de otra persona no se descifra: KMS exige el mismo
 * contexto para las dos operaciones.
 *
 * Gmail usa la misma llave con un contexto más (`source: "gmail"`), para que su
 * permiso tampoco se descifre copiado a la fila de Chat. Chat sigue cifrando
 * sólo con `{ userId }`: cambiarle el contexto dejaría ilegibles los permisos
 * que ya están guardados.
 */

/** Sin la llave configurada, la integración aparece deshabilitada. */
export function isChatEnabled(): boolean {
  return Boolean(process.env.ROADMAP_CHAT_KMS_KEY_ID);
}

let client: KMSClient | null = null;

function kms(): KMSClient {
  // La región sale de AWS_REGION: el SDK no la lee del metadata de la instancia.
  client ??= new KMSClient({});
  return client;
}

function keyId(): string {
  const id = process.env.ROADMAP_CHAT_KMS_KEY_ID;
  if (!id) throw new Error("Google Chat is not enabled on this instance.");
  return id;
}

/** Lo que distingue a qué fuente pertenece un permiso, además de la persona. */
export type ExtraContext = Record<string, string>;

export async function encryptToken(
  userId: string,
  plain: string,
  extra: ExtraContext = {}
): Promise<string> {
  const out = await kms().send(
    new EncryptCommand({
      KeyId: keyId(),
      Plaintext: Buffer.from(plain, "utf8"),
      EncryptionContext: { ...extra, userId },
    })
  );
  if (!out.CiphertextBlob) throw new Error("KMS returned no ciphertext.");
  return Buffer.from(out.CiphertextBlob).toString("base64");
}

export async function decryptToken(
  userId: string,
  cipher: string,
  extra: ExtraContext = {}
): Promise<string> {
  const out = await kms().send(
    new DecryptCommand({
      // Se fija la llave: una fila con un blob de otra llave no se descifra.
      KeyId: keyId(),
      CiphertextBlob: Buffer.from(cipher, "base64"),
      EncryptionContext: { ...extra, userId },
    })
  );
  if (!out.Plaintext) throw new Error("KMS returned no plaintext.");
  return Buffer.from(out.Plaintext).toString("utf8");
}
