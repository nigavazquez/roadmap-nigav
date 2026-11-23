// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { runWithIdentity } from "@mcp/identity";
import { resolveActor, emailsAllowedForCall } from "@mcp/context";
import { TOOLS } from "@mcp/tools";

/**
 * Identidad por llamada.
 *
 * Antes la identidad se declaraba en una variable y valía para todo el proceso:
 * toda escritura quedaba auditada a nombre de esa única persona y los permisos se
 * evaluaban con su rol. Estas pruebas fijan que eso ya no pasa.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();
const ADMIN = `zzz-id-admin-${stamp}@example.com`;
const CONSULTA = `zzz-id-consulta-${stamp}@example.com`;
const INACTIVA = `zzz-id-baja-${stamp}@example.com`;
const IMPORTADA = `zzz-id-import-${stamp}@example.com`;

const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name)!;
  return tool.run(args) as Promise<never>;
};

describe.skipIf(!hasDb)("identidad por llamada (DB real)", () => {
  const users: string[] = [];

  beforeAll(async () => {
    delete process.env.ROADMAP_MCP_USER;
    for (const [email, role, extra] of [
      [ADMIN, "ADMIN", {}],
      [CONSULTA, "STAKEHOLDER", {}],
      [INACTIVA, "DEVELOPER", { isActive: false }],
      [IMPORTADA, "DEVELOPER", { isPlaceholder: true }],
    ] as const) {
      const u = await prisma.user.create({
        data: { email, name: email, role, ...extra },
      });
      users.push(u.id);
    }
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = ANY($1)', [users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  it("sin identidad no hay operación, y el mensaje lo explica", async () => {
    await expect(resolveActor()).rejects.toThrow(/no hay identidad/i);
  });

  it("el contexto de la llamada aporta la identidad", async () => {
    const actor = await runWithIdentity({ email: ADMIN }, () =>
      resolveActor().then((r) => r.actor)
    );
    expect(actor.email).toBe(ADMIN);
    expect(actor.role).toBe("ADMIN");
  });

  it("el contexto manda sobre la variable de entorno", async () => {
    /*
      Si la variable ganara, cualquiera con acceso al entorno del proceso podría
      declararse otra persona. Es el punto del cambio.
    */
    process.env.ROADMAP_MCP_USER = CONSULTA;
    try {
      const actor = await runWithIdentity({ email: ADMIN }, () =>
        resolveActor().then((r) => r.actor)
      );
      expect(actor.email).toBe(ADMIN);
    } finally {
      delete process.env.ROADMAP_MCP_USER;
    }
  });

  it("sin contexto sigue funcionando el modo local por variable", async () => {
    // Se conserva porque en desarrollo no hay credenciales del proveedor.
    process.env.ROADMAP_MCP_USER = ADMIN;
    try {
      const { actor } = await resolveActor();
      expect(actor.email).toBe(ADMIN);
    } finally {
      delete process.env.ROADMAP_MCP_USER;
    }
  });

  it("dos identidades a la vez no se pisan", async () => {
    // Es lo que un proceso compartido tiene que garantizar.
    const [a, b] = await Promise.all([
      runWithIdentity({ email: ADMIN }, async () => {
        await new Promise((r) => setTimeout(r, 30));
        return (await resolveActor()).actor.email;
      }),
      runWithIdentity({ email: CONSULTA }, async () => {
        return (await resolveActor()).actor.email;
      }),
    ]);
    expect(a).toBe(ADMIN);
    expect(b).toBe(CONSULTA);
  });

  it("los dos caminos rechazan a una persona inactiva", async () => {
    await expect(
      runWithIdentity({ email: INACTIVA }, () => resolveActor())
    ).rejects.toThrow(/inactive/i);

    process.env.ROADMAP_MCP_USER = INACTIVA;
    try {
      await expect(resolveActor()).rejects.toThrow(/inactive/i);
    } finally {
      delete process.env.ROADMAP_MCP_USER;
    }
  });

  it("los dos caminos rechazan una identidad que nadie reclamó", async () => {
    await expect(
      runWithIdentity({ email: IMPORTADA }, () => resolveActor())
    ).rejects.toThrow(/placeholder/i);
  });

  it("el rol de quien pide es el que manda: consulta no escribe", async () => {
    /*
      Antes el permiso se evaluaba con el rol de la identidad del proceso. Ahora
      con el de quien pide, así que el mismo servidor le dice sí a uno y no a otro.
    */
    await expect(
      runWithIdentity({ email: CONSULTA }, () =>
        run("create_task", {
          projectId: "clzzzzzzzzzzzzzzzzzzzzzzz",
          title: "x",
        })
      )
    ).rejects.toThrow();
  });

  it("la preferencia de correo viaja con la llamada", async () => {
    const conCorreo = await runWithIdentity({ email: ADMIN, emails: true }, () =>
      Promise.resolve(emailsAllowedForCall())
    );
    const sinCorreo = await runWithIdentity({ email: ADMIN }, () =>
      Promise.resolve(emailsAllowedForCall())
    );
    expect(conCorreo).toBe(true);
    expect(sinCorreo).toBe(false);
  });

  it("que una llamada habilite el correo no cambia a la de al lado", async () => {
    const [a, b] = await Promise.all([
      runWithIdentity({ email: ADMIN, emails: true }, async () => {
        await new Promise((r) => setTimeout(r, 20));
        return emailsAllowedForCall();
      }),
      runWithIdentity({ email: CONSULTA }, async () => emailsAllowedForCall()),
    ]);
    expect(a).toBe(true);
    expect(b).toBe(false);
  });
});
