// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import {
  MAX_OWN_CREDENTIALS,
  generateCredential,
  resolveCredential,
  revokeCredential,
} from "@/modules/mcp-credentials/service";
import { NotFoundError, ValidationError } from "@/lib/errors";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe.skipIf(!hasDb)("credenciales del MCP (DB real)", () => {
  const users: string[] = [];
  let activo = "";
  let inactivo = "";
  let importado = "";
  let email = "";

  beforeAll(async () => {
    const mk = async (suf: string, extra: object = {}) => {
      const u = await prisma.user.create({
        data: {
          email: `zzz-cred-${suf}-${stamp}@example.com`,
          name: `Cred ${suf}`,
          role: "DEVELOPER",
          ...extra,
        },
      });
      users.push(u.id);
      return u;
    };
    const a = await mk("activo");
    activo = a.id;
    email = a.email;
    inactivo = (await mk("baja", { isActive: false })).id;
    importado = (await mk("import", { isPlaceholder: true })).id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "McpCredential" WHERE "userId" = ANY($1)', [users]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityType" = $1', ["McpCredential"]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  it("el valor en claro se devuelve una vez y no queda guardado", async () => {
    const c = await generateCredential(activo, "laptop", null);
    expect(c.token).toMatch(/^roadmap_mcp_/);

    const fila = await prisma.mcpCredential.findFirst({
      where: { id: c.id },
      select: { tokenHash: true, hint: true },
    });
    // Ni el valor ni un prefijo suyo: sólo el hash y los últimos caracteres.
    expect(fila!.tokenHash).not.toContain(c.token);
    expect(c.token).not.toContain(fila!.tokenHash);
    expect(fila!.hint).toBe(c.token.slice(-6));
  });

  it("resuelve al dueño de la credencial", async () => {
    const c = await generateCredential(activo, "otra", null);
    expect(await resolveCredential(c.token)).toEqual({ email });
  });

  it("rechaza cualquier valor que no sea el emitido", async () => {
    const c = await generateCredential(activo, "tercera", null);
    for (const malo of [
      null,
      undefined,
      "",
      "cualquier-cosa",
      c.token.slice(0, -1), // un caracter menos
      c.token + "x", // uno más
      c.token.replace("roadmap_mcp_", ""), // sin el prefijo
    ]) {
      expect(await resolveCredential(malo), String(malo)).toBeNull();
    }
  });

  it("no se emite a alguien inactivo ni a un registro sin reclamar", async () => {
    // Las mismas condiciones que exige la verificación de identidad: emitir una
    // credencial que va a ser rechazada en la primera llamada no sirve a nadie.
    await expect(generateCredential(inactivo, "x", null)).rejects.toThrow(ValidationError);
    await expect(generateCredential(importado, "x", null)).rejects.toThrow(ValidationError);
  });

  it("una credencial deja de resolver si la persona queda inactiva", async () => {
    const c = await generateCredential(activo, "para-dar-de-baja", null);
    expect(await resolveCredential(c.token)).not.toBeNull();

    await prisma.user.update({ where: { id: activo }, data: { isActive: false } });
    try {
      // Sin revocar nada a mano: dar de baja corta el acceso.
      expect(await resolveCredential(c.token)).toBeNull();
    } finally {
      await prisma.user.update({ where: { id: activo }, data: { isActive: true } });
    }
  });

  it("revocar borra de verdad, no marca", async () => {
    /*
      `McpCredential` no está en la lista de borrado lógico a propósito. Si lo
      estuviera, `delete` sería un `update` y la credencial revocada seguiría
      validando — lo peor posible.
    */
    const c = await generateCredential(activo, "a-revocar", null);
    await revokeCredential(c.id, null);

    const cruda = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      'SELECT count(*)::bigint AS n FROM "McpCredential" WHERE id = $1',
      c.id
    );
    expect(Number(cruda[0].n)).toBe(0);
    expect(await resolveCredential(c.token)).toBeNull();
  });

  it("dos credenciales de la misma persona no colisionan", async () => {
    const a = await generateCredential(activo, "una", null);
    const b = await generateCredential(activo, "dos", null);
    expect(a.token).not.toBe(b.token);
    expect(await resolveCredential(a.token)).toEqual({ email });
    expect(await resolveCredential(b.token)).toEqual({ email });
  });

  it("registra el uso, para poder detectar las que sobran", async () => {
    const c = await generateCredential(activo, "usada", null);
    expect(
      (await prisma.mcpCredential.findFirst({ where: { id: c.id } }))!.lastUsedAt
    ).toBeNull();
    await resolveCredential(c.token);
    await new Promise((r) => setTimeout(r, 120));
    expect(
      (await prisma.mcpCredential.findFirst({ where: { id: c.id } }))!.lastUsedAt
    ).not.toBeNull();
  });

  /* ------------------------------------------------- las propias (Settings) */

  it("revocar desde la gestión propia: una ajena responde que no existe", async () => {
    const ajena = await generateCredential(activo, "ajena", null);
    const otro = await prisma.user.create({
      data: { email: `zzz-cred-otro-${stamp}@example.com`, name: "Otro", role: "DEVELOPER" },
    });
    users.push(otro.id);
    await expect(revokeCredential(ajena.id, otro.id, otro.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await prisma.mcpCredential.count({ where: { id: ajena.id } })).toBe(1);
    // Su dueña sí puede.
    await revokeCredential(ajena.id, activo, activo);
    expect(await prisma.mcpCredential.count({ where: { id: ajena.id } })).toBe(0);
  });

  it("el tope cuenta todas las de la persona; el administrador puede pasarlo", async () => {
    const tope = await prisma.user.create({
      data: { email: `zzz-cred-tope-${stamp}@example.com`, name: "Tope", role: "DEVELOPER" },
    });
    users.push(tope.id);
    // Una emitida por el administrador ocupa lugar igual que una propia.
    const delAdmin = await generateCredential(tope.id, "admin", null);
    const propias = [];
    for (let n = 1; n < MAX_OWN_CREDENTIALS; n++) {
      propias.push(await generateCredential(tope.id, `c${n}`, tope.id, { own: true }));
    }
    await expect(
      generateCredential(tope.id, "una más", tope.id, { own: true })
    ).rejects.toThrow(/Revoke one/);
    // El administrador no tiene tope.
    const extra = await generateCredential(tope.id, "admin 2", null);
    await revokeCredential(extra.id, null);
    // Revocar cualquiera libera el lugar, también la que emitió el administrador.
    await revokeCredential(delAdmin.id, null);
    await expect(generateCredential(tope.id, "otra", tope.id, { own: true })).resolves.toBeTruthy();
    expect(propias).toHaveLength(MAX_OWN_CREDENTIALS - 1);
  });

  it("la emisión y la revocación propias quedan en la auditoría a nombre de la persona", async () => {
    const quien = await prisma.user.create({
      data: { email: `zzz-cred-audit-${stamp}@example.com`, name: "Audit", role: "DEVELOPER" },
    });
    users.push(quien.id);
    const c = await generateCredential(quien.id, "notebook", quien.id, { own: true });
    await revokeCredential(c.id, quien.id, quien.id);
    const log = await prisma.activityLog.findMany({
      where: { entityType: "McpCredential", entityId: c.id },
      orderBy: { createdAt: "asc" },
      select: { action: true, actorId: true, newValue: true, oldValue: true },
    });
    expect(log.map((e) => [e.action, e.actorId])).toEqual([
      ["CREATE", quien.id],
      ["DELETE", quien.id],
    ]);
    // Ni el valor ni su hash en la auditoría: sólo el nombre y la huella.
    for (const e of log) expect(`${e.newValue}${e.oldValue}`).not.toContain(c.token);
  });
});
