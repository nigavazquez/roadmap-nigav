// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { claimPlaceholder } from "@/lib/auth/claim-placeholder";
import {
  generateCredential,
  resolveCredential,
} from "@/modules/mcp-credentials/service";
import {
  SIGNED_IN_WHERE,
  SIGN_IN_SELECT,
  factsOf,
  hasSignedIn,
} from "@/lib/signed-in";
import { createInvitedUser } from "@/modules/users/service";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

/**
 * El bug que cubre esto: la marca de "todavía no inició sesión" no tenía camino
 * de apagado, así que quien entraba con Google seguía marcado y la app le
 * negaba para siempre una credencial MCP.
 */
describe.skipIf(!hasDb)("reclamo del placeholder al iniciar sesión (DB real)", () => {
  const users: string[] = [];
  let importado = "";
  let normal = "";

  beforeAll(async () => {
    const mk = async (suf: string, extra: object = {}) => {
      const u = await prisma.user.create({
        data: {
          email: `zzz-claim-${suf}-${stamp}@example.com`,
          name: `Claim ${suf}`,
          role: "DEVELOPER",
          ...extra,
        },
      });
      users.push(u.id);
      return u.id;
    };
    importado = await mk("import", { isPlaceholder: true });
    normal = await mk("normal");
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "McpCredential" WHERE "userId" = ANY($1)', [users]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  it("apaga la marca y deja emitir la credencial que antes se negaba", async () => {
    await expect(generateCredential(importado, "antes", null)).rejects.toThrow(
      /never signed in/
    );

    await claimPlaceholder(importado);

    const row = await prisma.user.findFirst({
      where: { id: importado },
      select: { isPlaceholder: true },
    });
    expect(row?.isPlaceholder).toBe(false);

    const cred = await generateCredential(importado, "despues", null);
    expect(cred.token).toMatch(/^roadmap_mcp_/);
  });

  it("deja la transición en la auditoría, a nombre de quien entró", async () => {
    const log = await prisma.activityLog.findFirst({
      where: { entityType: "User", entityId: importado, field: "isPlaceholder" },
    });
    expect(log).not.toBeNull();
    expect(log?.actorId).toBe(importado);
    expect(log?.oldValue).toBe("true");
    expect(log?.newValue).toBe("false");
  });

  it("no escribe ni audita a quien ya tenía la marca apagada", async () => {
    await claimPlaceholder(normal);
    const log = await prisma.activityLog.count({
      where: { entityType: "User", entityId: normal, field: "isPlaceholder" },
    });
    expect(log).toBe(0);
  });

  it("es idempotente: el segundo ingreso no vuelve a auditar", async () => {
    await claimPlaceholder(importado);
    const log = await prisma.activityLog.count({
      where: { entityType: "User", entityId: importado, field: "isPlaceholder" },
    });
    expect(log).toBe(1);
  });
});

/**
 * El invariante del campo, que es lo que evita que esto vuelva por otra puerta.
 *
 * `isPlaceholder` significa "no inició sesión", y la verdad de eso es tener una
 * fila en `Account`. Los dos caminos de alta tienen que nacer coherentes con
 * eso: el importador de ADO ya lo hacía, el alta por invitación no, y esa
 * diferencia era la misma mentira en la otra dirección —alguien que nunca entró
 * pasando el control que exige haber entrado—.
 */
describe.skipIf(!hasDb)("el invariante del campo en los altas (DB real)", () => {
  const users: string[] = [];

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  it("quien invita un admin nace sin poder recibir credencial, porque no entró", async () => {
    const email = `zzz-inv-${stamp}@example.com`;
    const invited = await createInvitedUser(
      { email, name: "Invitada", role: "DEVELOPER", projects: [] },
      null
    );
    users.push(invited.id);

    const row = await prisma.user.findFirst({
      where: { id: invited.id },
      select: { isPlaceholder: true, _count: { select: { accounts: true } } },
    });
    expect(row?._count.accounts).toBe(0);
    // El invariante: sin cuenta ⇒ marcada.
    expect(row?.isPlaceholder).toBe(true);

    await expect(generateCredential(invited.id, "sin entrar", null)).rejects.toThrow(
      /never signed in/
    );
  });

  it("y pasa a poder recibirla recién cuando entra", async () => {
    const invited = users[users.length - 1];
    await claimPlaceholder(invited);
    const cred = await generateCredential(invited, "ya entro", null);
    expect(cred.token).toMatch(/^roadmap_mcp_/);
    await prisma.mcpCredential.deleteMany({ where: { userId: invited } });
  });

  it("nadie que haya entrado queda tratado como que no, en toda la base", async () => {
    /*
      Sobre toda la base, no sólo sobre lo que crea este archivo.

      Lo que se fija es el efecto, no el dato: una marca vieja puede existir
      —el bug era que existía y nadie la limpiaba— y no debe negarle nada a
      quien tiene cuenta. Afirmar que el dato está impecable sería más
      estricto que lo que el sistema necesita, y volvería a hacer depender la
      corrección de una limpieza.
    */
    const conCuenta = await prisma.user.findMany({
      where: { accounts: { some: {} } },
      select: SIGN_IN_SELECT,
    });
    const negados = conCuenta.filter((u) => !hasSignedIn(factsOf(u)));
    expect(negados).toEqual([]);
  });
});

/**
 * El caso de Martín Paz, que es el que apagar la marca al ingresar no
 * alcanzaba a cubrir: marca puesta y `Account` vinculada desde el primer día.
 * Con sesiones JWT, quien ya está adentro no vuelve a pasar por el ingreso en
 * semanas, así que el arreglo no podía depender de que la marca se limpiara.
 */
describe.skipIf(!hasDb)("marca vieja contra cuenta vinculada (DB real)", () => {
  const users: string[] = [];
  let conCuenta = "";
  let sinCuenta = "";

  beforeAll(async () => {
    const mk = async (suf: string, cuenta: boolean) => {
      const u = await prisma.user.create({
        data: {
          email: `zzz-vieja-${suf}-${stamp}@example.com`,
          name: `Vieja ${suf}`,
          role: "DEVELOPER",
          // Las dos nacen marcadas: la única diferencia es el hecho.
          isPlaceholder: true,
          ...(cuenta
            ? {
                accounts: {
                  create: {
                    type: "oidc",
                    provider: "google",
                    providerAccountId: `zzz-${suf}-${stamp}`,
                  },
                },
              }
            : {}),
        },
      });
      users.push(u.id);
      return u.id;
    };
    conCuenta = await mk("entro", true);
    sinCuenta = await mk("nunca", false);
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "McpCredential" WHERE "userId" = ANY($1)', [users]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [users]);
    await c.query('DELETE FROM "Account" WHERE "userId" = ANY($1)', [users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  it("con la marca puesta pero cuenta vinculada, la credencial se emite", async () => {
    const cred = await generateCredential(conCuenta, "caso franco", null);
    expect(cred.token).toMatch(/^roadmap_mcp_/);
  });

  it("y esa credencial resuelve, sin esperar que la marca se limpie", async () => {
    const cred = await generateCredential(conCuenta, "resolucion", null);
    const quien = await resolveCredential(cred.token);
    expect(quien?.email).toContain("zzz-vieja-entro-");
  });

  it("con la marca puesta y sin cuenta, se sigue negando", async () => {
    await expect(generateCredential(sinCuenta, "nunca entro", null)).rejects.toThrow(
      /never signed in/
    );
  });

  it("la marca vieja tampoco lo esconde de las menciones", async () => {
    const mencionables = await prisma.user.findMany({
      where: { id: { in: [conCuenta, sinCuenta] }, ...SIGNED_IN_WHERE },
      select: { id: true },
    });
    expect(mencionables.map((u) => u.id)).toEqual([conCuenta]);
  });
});
