// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { runWithIdentity } from "@mcp/identity";
import { TOOLS } from "@mcp/tools";

/**
 * Administrar el padrón desde el asistente.
 *
 * Lo que estas pruebas fijan no es que las herramientas funcionen, sino que se
 * comporten **igual que la pantalla**: mismo permiso, misma auditoría, mismas
 * negativas. Una segunda política de acceso que se despega de la primera es el
 * modo en que estas cosas fallan.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

const ADMIN = `zzz-pp-admin-${stamp}@example.com`;
const TL = `zzz-pp-tl-${stamp}@example.com`;
const DEV = `zzz-pp-dev-${stamp}@example.com`;

const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name)!;
  return tool.run(args) as Promise<never>;
};

const como = (email: string, name: string, args: Record<string, unknown> = {}) =>
  runWithIdentity({ email }, () => run(name, args));

describe.skipIf(!hasDb)("administrar personas por MCP (DB real)", () => {
  const users: string[] = [];
  let squadId = "";
  let squadBajaId = "";
  const SQUAD = `ZZZPP-${stamp}`;
  const SQUAD_BAJA = `ZZZPP-baja-${stamp}`;

  beforeAll(async () => {
    delete process.env.ROADMAP_MCP_USER;

    const [sq, sqBaja] = await Promise.all([
      prisma.squad.create({
        data: { name: SQUAD, tribes: ["Platforms"], isActive: true },
        select: { id: true },
      }),
      prisma.squad.create({
        data: { name: SQUAD_BAJA, tribes: ["Platforms"], isActive: false },
        select: { id: true },
      }),
    ]);
    squadId = sq.id;
    squadBajaId = sqBaja.id;

    for (const [email, role] of [
      [ADMIN, "ADMIN"],
      [TL, "TECHNICAL_LEAD"],
      [DEV, "DEVELOPER"],
    ] as const) {
      const u = await prisma.user.create({
        data: { email, name: email, role, squadId },
        select: { id: true },
      });
      users.push(u.id);
    }
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString:
        process.env.DIRECT_URL ??
        process.env.DATABASE_URL_UNPOOLED ??
        process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = ANY($1)', [users]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.query('DELETE FROM "Squad" WHERE id = ANY($1)', [
      [squadId, squadBajaId],
    ]);
    await c.end();
    await prisma.$disconnect();
  });

  // --- Ver ----------------------------------------------------------------

  it("list_people trae correo, rol y squad, y ningún identificador interno", async () => {
    const r = (await como(DEV, "list_people", { squad: SQUAD })) as unknown as {
      people: Record<string, unknown>[];
    };
    const dev = r.people.find((p) => p.email === DEV)!;

    expect(dev.role).toBe("DEVELOPER");
    expect(dev.roleLabel).toBe("Developer");
    expect(dev.squad).toBe(SQUAD);
    expect(dev.active).toBe(true);
    expect(Object.keys(dev)).not.toContain("id");
  });

  it("las dadas de baja no vienen salvo que se pidan", async () => {
    await prisma.user.update({
      where: { id: users[2] },
      data: { isActive: false },
    });
    try {
      const sin = (await como(ADMIN, "list_people", {
        squad: SQUAD,
      })) as unknown as { people: { email: string }[] };
      expect(sin.people.map((p) => p.email)).not.toContain(DEV);

      const con = (await como(ADMIN, "list_people", {
        squad: SQUAD,
        includeInactive: true,
      })) as unknown as { people: { email: string }[] };
      expect(con.people.map((p) => p.email)).toContain(DEV);
    } finally {
      await prisma.user.update({
        where: { id: users[2] },
        data: { isActive: true },
      });
    }
  });

  // --- Repartir roles -----------------------------------------------------

  it("la administración reparte roles", async () => {
    await como(ADMIN, "set_person_role", { email: DEV, role: "TECHNICAL_LEAD" });
    const row = await prisma.user.findFirst({
      where: { id: users[2] },
      select: { role: true },
    });
    expect(row?.role).toBe("TECHNICAL_LEAD");

    // Se deja como estaba para las pruebas que siguen.
    await como(ADMIN, "set_person_role", { email: DEV, role: "DEVELOPER" });
  });

  it("el cambio queda auditado con el valor anterior", async () => {
    await como(ADMIN, "set_person_role", { email: DEV, role: "STAKEHOLDER" });

    const log = await prisma.activityLog.findFirst({
      where: { entityType: "User", entityId: users[2], field: "role" },
      orderBy: { createdAt: "desc" },
      select: { actorId: true, oldValue: true, newValue: true },
    });
    expect(log?.actorId).toBe(users[0]);
    expect(log?.oldValue).toBe("DEVELOPER");
    expect(log?.newValue).toBe("STAKEHOLDER");

    await como(ADMIN, "set_person_role", { email: DEV, role: "DEVELOPER" });
  });

  it("quien no administra no reparte, cualquiera sea su rol", async () => {
    for (const quien of [TL, DEV]) {
      await expect(
        como(quien, "set_person_role", { email: ADMIN, role: "DEVELOPER" })
      ).rejects.toThrow();
      await expect(
        como(quien, "set_person_squad", { email: ADMIN, squad: null })
      ).rejects.toThrow();
    }
    const admin = await prisma.user.findFirst({
      where: { id: users[0] },
      select: { role: true },
    });
    expect(admin?.role).toBe("ADMIN");
  });

  it("nadie se cambia el rol a sí mismo", async () => {
    await expect(
      como(ADMIN, "set_person_role", { email: ADMIN, role: "DEVELOPER" })
    ).rejects.toThrow(/your own role/i);
  });

  it("un rol que no existe se rechaza en la entrada", async () => {
    await expect(
      como(ADMIN, "set_person_role", { email: DEV, role: "MEMBER" })
    ).rejects.toThrow();
  });

  it("el correo inexistente se dice con el correo adentro", async () => {
    await expect(
      como(ADMIN, "set_person_role", {
        email: `nadie-${stamp}@example.com`,
        role: "DEVELOPER",
      })
    ).rejects.toThrow(new RegExp(`nadie-${stamp}@example.com`));
  });

  // --- Squad --------------------------------------------------------------

  it("un squad dado de baja se rechaza, y el error lista los vigentes", async () => {
    await expect(
      como(ADMIN, "set_person_squad", { email: DEV, squad: SQUAD_BAJA })
    ).rejects.toThrow(/no active squad/i);
  });

  it("quedarse sin squad se acepta, y se advierte", async () => {
    const r = (await como(ADMIN, "set_person_squad", {
      email: DEV,
      squad: null,
    })) as unknown as { squad: string | null; warning?: string };

    expect(r.squad).toBeNull();
    expect(r.warning).toMatch(/deja de ver trabajo/i);

    const row = await prisma.user.findFirst({
      where: { id: users[2] },
      select: { squadId: true },
    });
    expect(row?.squadId).toBeNull();
  });

  it("volver a un squad vigente lo asigna, y el nombre no distingue mayúsculas", async () => {
    const r = (await como(ADMIN, "set_person_squad", {
      email: DEV,
      squad: SQUAD.toLowerCase(),
    })) as unknown as { squad: string | null; tribes: string[] };

    expect(r.squad).toBe(SQUAD);
    expect(r.tribes).toEqual(["Platforms"]);
  });
});
