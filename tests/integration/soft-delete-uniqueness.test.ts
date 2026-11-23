// @vitest-environment node
import "dotenv/config";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { INCLUYENDO_ELIMINADOS, findOrRestore } from "@/lib/identity";
import { deleteSquad } from "@/modules/squads/service";
import { createInvitedUser } from "@/modules/users/service";

/**
 * El caso que originó todo esto: un registro eliminado seguía ocupando su
 * nombre. No aparecía en ninguna pantalla y a la vez impedía crear otro igual
 * —"no lo veo, pero me dice que ya existe"—, sin forma de salir desde la
 * interfaz.
 *
 * Las tres estrategias se prueban por separado porque son tres reglas
 * distintas, no tres variantes de la misma.
 */
const marca = `ZZZSDU-${Date.now()}`;
const creados: string[] = [];

async function purgar(tabla: string, campo: string) {
  await prisma.$executeRawUnsafe(
    `DELETE FROM "${tabla}" WHERE "${campo}" LIKE $1`,
    `${marca}%`
  );
}

beforeAll(async () => {
  await purgar("Squad", "name");
  await purgar("Category", "name");
});

afterAll(async () => {
  await prisma.$executeRawUnsafe(
    'DELETE FROM "Roadmap" WHERE name LIKE $1',
    `${marca}%`
  );
  await purgar("Squad", "name");
  await purgar("Category", "name");
  for (const id of creados) {
    await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE id = $1', id);
  }
});

describe("identidades que escribe una persona", () => {
  it("un nombre eliminado no bloquea volver a usarlo", async () => {
    const name = `${marca}-cat`;
    const primera = await prisma.category.create({ data: { name } });
    await prisma.category.delete({ where: { id: primera.id } });

    // La regla completa: invisible para las lecturas...
    expect(await prisma.category.findFirst({ where: { name } })).toBeNull();
    // ...y sin embargo el nombre queda libre.
    const segunda = await prisma.category.create({ data: { name } });
    expect(segunda.id).not.toBe(primera.id);

    // Y siguen sin poder existir dos vigentes con el mismo nombre.
    await expect(prisma.category.create({ data: { name } })).rejects.toThrow();
  });

  it("el período de un roadmap eliminado tampoco: es el bug de producción", async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-sq-roadmap`, tribes: [] },
    });
    creados.push(squad.id);
    const base = {
      year: 2094,
      quarter: "Q3" as const,
      squadId: squad.id,
      status: "DRAFT" as const,
    };

    const primero = await prisma.roadmap.create({
      data: { ...base, name: `${marca}-rm-1` },
    });
    await prisma.roadmap.delete({ where: { id: primero.id } });

    const segundo = await prisma.roadmap.create({
      data: { ...base, name: `${marca}-rm-2` },
    });
    expect(segundo.id).not.toBe(primero.id);
    await expect(
      prisma.roadmap.create({ data: { ...base, name: `${marca}-rm-3` } })
    ).rejects.toThrow();
  });
});

describe("claves de reconciliación de importaciones", () => {
  it("restaurar en vez de crear un segundo registro", async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-sq-reconc`, tribes: [] },
    });
    creados.push(squad.id);

    const primera = await findOrRestore<{ id: string; deletedAt: Date | null }>(
      prisma.squad,
      { name: squad.name },
      { name: squad.name, tribes: [] }
    );
    expect(primera.outcome).toBe("found");

    await prisma.squad.delete({ where: { id: squad.id } });

    const segunda = await findOrRestore<{ id: string; deletedAt: Date | null }>(
      prisma.squad,
      { name: squad.name },
      { name: squad.name, tribes: [] }
    );
    expect(segunda.outcome).toBe("restored");
    // Lo que importa: es el mismo registro, no uno nuevo al lado.
    expect(segunda.record.id).toBe(squad.id);
    expect(await prisma.squad.findFirst({ where: { id: squad.id } })).not.toBeNull();
  });

  it("una tercera corrida no cambia el conteo: sigue siendo re-ejecutable", async () => {
    const name = `${marca}-sq-idem`;
    const contar = () =>
      prisma.squad.count({ where: { name, deletedAt: INCLUYENDO_ELIMINADOS } });

    const a = await findOrRestore<{ id: string; deletedAt: Date | null }>(
      prisma.squad, { name }, { name, tribes: [] }
    );
    creados.push(a.record.id);
    expect(a.outcome).toBe("created");
    const trasPrimera = await contar();

    await findOrRestore(prisma.squad, { name }, { name, tribes: [] });
    await findOrRestore(prisma.squad, { name }, { name, tribes: [] });
    expect(await contar()).toBe(trasPrimera);
  });
});

describe("configuración sin dependientes", () => {
  it("borrar un squad sin nada colgando lo borra de verdad", async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-sq-vacio`, tribes: [] },
    });
    await deleteSquad(squad.id, null);

    const quedan = await prisma.squad.count({
      where: { id: squad.id, deletedAt: INCLUYENDO_ELIMINADOS },
    });
    expect(quedan).toBe(0);
  });

  it("la auditoría sobrevive a la fila que documenta", async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-sq-auditado`, tribes: [] },
    });
    await deleteSquad(squad.id, null);

    const log = await prisma.activityLog.findFirst({
      where: { entityType: "Squad", entityId: squad.id, action: "DELETE" },
    });
    expect(log?.oldValue).toBe(squad.name);

    await prisma.$executeRawUnsafe(
      'DELETE FROM "ActivityLog" WHERE "entityId" = $1',
      squad.id
    );
  });

  it("con dependientes no se borra, y dice cuántos son", async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-sq-ocupado`, tribes: [] },
    });
    creados.push(squad.id);
    const rm = await prisma.roadmap.create({
      data: {
        name: `${marca}-rm-dep`,
        year: 2094,
        quarter: "Q1",
        squadId: squad.id,
        status: "DRAFT",
      },
    });

    await expect(deleteSquad(squad.id, null)).rejects.toThrow(/1 roadmap/);
    expect(await prisma.squad.findFirst({ where: { id: squad.id } })).not.toBeNull();

    await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE id = $1', rm.id);
  });
});

describe("un rechazo por identidad repetida explica dónde mirar", () => {
  const correo = `${marca.toLowerCase()}@example.com`;

  afterAll(async () => {
    await prisma.$executeRawUnsafe('DELETE FROM "User" WHERE email LIKE $1', `${marca.toLowerCase()}%`);
  });

  it("ocupada por alguien visible: remite a la lista, que es donde está", async () => {
    await createInvitedUser(
      { email: correo, name: "Persona de prueba", role: "DEVELOPER", projects: [] },
      null
    );
    await expect(
      createInvitedUser({ email: correo, role: "DEVELOPER", projects: [] }, null)
    ).rejects.toThrow(/user list/i);
  });

  it("ocupada por alguien eliminado: lo dice, en vez de mandar a una lista donde no está", async () => {
    const persona = await prisma.user.findFirstOrThrow({ where: { email: correo } });
    await prisma.user.delete({ where: { id: persona.id } });

    // La trampa original: invisible para la aplicación...
    expect(await prisma.user.findFirst({ where: { email: correo } })).toBeNull();

    // ...y el rechazo tiene que reconocerlo en vez de remitir a la lista.
    await expect(
      createInvitedUser({ email: correo, role: "DEVELOPER", projects: [] }, null)
    ).rejects.toThrow(/deleted/i);
    await expect(
      createInvitedUser({ email: correo, role: "DEVELOPER", projects: [] }, null)
    ).rejects.not.toThrow(/user list/i);
  });
});
