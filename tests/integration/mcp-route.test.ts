// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { generateCredential } from "@/modules/mcp-credentials/service";
import { POST } from "@/app/api/mcp/route";

/**
 * La ruta del servidor MCP.
 *
 * Se la llama como lo haría un cliente: peticiones JSON-RPC con la credencial en
 * la cabecera. Lo que más importa es que sin credencial válida no se responda
 * nada, ni siquiera qué herramientas existen.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

const call = (body: unknown, token?: string) =>
  POST(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  );

const initialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "prueba", version: "0" },
  },
};

describe.skipIf(!hasDb)("ruta /api/mcp (DB real)", () => {
  const users: string[] = [];
  let token = "";

  beforeAll(async () => {
    delete process.env.ROADMAP_MCP_USER;
    const u = await prisma.user.create({
      data: {
        email: `zzz-route-${stamp}@example.com`,
        name: `Route ${stamp}`,
        role: "ADMIN",
      },
    });
    users.push(u.id);
    token = (await generateCredential(u.id, "prueba", null)).token;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "McpCredential" WHERE "userId" = ANY($1)', [users]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityType"=$1', ["McpCredential"]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  it("sin credencial responde 401 y no enumera la superficie", async () => {
    const res = await call(initialize);
    expect(res.status).toBe(401);
    const texto = await res.text();
    // Ni un nombre de herramienta en el cuerpo del rechazo.
    expect(texto).not.toMatch(/list_projects|create_task|whoami/);
    expect(res.headers.get("www-authenticate")).toMatch(/Bearer/);
  });

  it("con una credencial que no existe, también 401", async () => {
    expect((await call(initialize, "roadmap_mcp_inventado")).status).toBe(401);
  });

  it("una credencial revocada deja de servir", async () => {
    const u = await prisma.user.create({
      data: {
        email: `zzz-route-rev-${stamp}@example.com`,
        name: "Revocada",
        role: "DEVELOPER",
      },
    });
    users.push(u.id);
    const c = await generateCredential(u.id, "temporal", null);
    expect((await call(initialize, c.token)).status).toBe(200);

    const { revokeCredential } = await import("@/modules/mcp-credentials/service");
    await revokeCredential(c.id, null);
    expect((await call(initialize, c.token)).status).toBe(401);
  });

  it("con credencial válida el protocolo arranca", async () => {
    const res = await call(initialize, token);
    expect(res.status).toBe(200);
    const cuerpo = await res.text();
    expect(cuerpo).toMatch(/roadmap-it/);
  });

  it("la identidad de la llamada sale de la credencial", async () => {
    // `whoami` informa con qué identidad se escribe. Es la comprobación de que
    // la credencial y la identidad son la misma cosa por esta vía.
    await call(initialize, token);
    const res = await call(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "whoami", arguments: {} },
      },
      token
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(new RegExp(`zzz-route-${stamp}`));
  });
});
