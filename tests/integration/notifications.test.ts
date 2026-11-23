// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { notify, notifyMany, notifyProjectLeads } from "@/modules/notifications/service";

/**
 * A quién le llega una notificación.
 *
 * El módulo no tenía pruebas y decide dos cosas que se notan cuando fallan: que
 * no te avisen de lo que hiciste vos —ruido que enseña a ignorar la campanita—
 * y que a un líder que además es responsable no le lleguen dos copias.
 *
 * El correo queda afuera: en las pruebas `isEmailEnabled()` es falso porque no
 * hay RESEND_API_KEY, que es también el caso de desarrollo.
 */
const marca = `ZZZNOTIF-${Date.now()}`;
let lider = "";
let colaborador = "";
let duenio = "";
let projectId = "";

const nuevas = (recipientId: string) =>
  prisma.notification.findMany({
    where: { recipientId, title: { startsWith: marca } },
    select: { title: true, entityType: true, entityId: true },
  });

beforeAll(async () => {
  /*
    Quién conduce lo dice el rol global, no la membresía: el "lider" es un
    TECHNICAL_LEAD y el "colab" un DEVELOPER, los dos integrantes del mismo
    proyecto. Es justo lo que distingue este caso.
  */
  const usuarios = await Promise.all(
    (
      [
        ["lider", "TECHNICAL_LEAD"],
        ["colab", "DEVELOPER"],
        ["duenio", "DEVELOPER"],
      ] as const
    ).map(([rol, role]) =>
      prisma.user.create({
        data: {
          email: `${marca}-${rol}@example.com`.toLowerCase(),
          name: `${marca}-${rol}`,
          role,
        },
      })
    )
  );
  [lider, colaborador, duenio] = usuarios.map((u) => u.id);

  const squad = await prisma.squad.create({
    data: { name: `${marca}-sq`, tribes: [`${marca}-tribu`] },
  });
  const roadmap = await prisma.roadmap.create({
    data: {
      name: `${marca}-rm`,
      year: 2099,
      quarter: "Q4",
      status: "DRAFT",
      squadId: squad.id,
    },
  });
  const project = await prisma.project.create({
    data: { roadmapId: roadmap.id, name: `${marca}-pr`, ownerId: duenio },
  });
  projectId = project.id;

  await prisma.projectMember.createMany({
    data: [
      { projectId, userId: lider },
      { projectId, userId: colaborador },
    ],
  });
});

afterAll(async () => {
  await prisma.$executeRawUnsafe('DELETE FROM "Notification" WHERE title LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "ProjectMember" WHERE "projectId" = $1', projectId);
  await prisma.$executeRawUnsafe('DELETE FROM "Project" WHERE name LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "Roadmap" WHERE name LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "Squad" WHERE name LIKE $1', `${marca}%`);
  await prisma.$executeRawUnsafe('DELETE FROM "User" WHERE name LIKE $1', `${marca}%`);
});

describe("notify", () => {
  it("guarda la notificación con su entidad, que es lo que arma el enlace", async () => {
    await notify(colaborador, {
      type: "STATUS_CHANGED",
      title: `${marca} tenés algo`,
      entityType: "Project",
      entityId: projectId,
    });
    const filas = await nuevas(colaborador);
    expect(filas).toEqual([
      {
        title: `${marca} tenés algo`,
        entityType: "Project",
        entityId: projectId,
      },
    ]);
  });
});

describe("notifyMany", () => {
  it("no te avisa de lo que hiciste vos", async () => {
    await notifyMany(
      [lider, duenio],
      { type: "STATUS_CHANGED", title: `${marca} cambio del líder` },
      lider
    );
    expect(await nuevas(lider)).toHaveLength(0);
    expect(await nuevas(duenio)).toHaveLength(1);
  });

  it("un destinatario repetido recibe una sola", async () => {
    await notifyMany(
      [colaborador, colaborador, colaborador],
      { type: "STATUS_CHANGED", title: `${marca} repetida` },
      null
    );
    const repetidas = (await nuevas(colaborador)).filter(
      (n) => n.title === `${marca} repetida`
    );
    expect(repetidas).toHaveLength(1);
  });

  it("una lista que queda vacía no escribe nada", async () => {
    const antes = await prisma.notification.count({
      where: { title: { startsWith: marca } },
    });
    await notifyMany([null, undefined, lider], { type: "STATUS_CHANGED", title: `${marca} nadie` }, lider);
    const despues = await prisma.notification.count({
      where: { title: { startsWith: marca } },
    });
    expect(despues).toBe(antes);
  });
});

describe("notifyProjectLeads", () => {
  it("les llega a los Technical Lead y al responsable, y no al resto del equipo", async () => {
    await notifyProjectLeads(projectId, {
      type: "STATUS_CHANGED",
      title: `${marca} avisen a los que conducen`,
    });

    const titulo = `${marca} avisen a los que conducen`;
    const tiene = async (id: string) =>
      (await nuevas(id)).some((n) => n.title === titulo);

    expect(await tiene(lider)).toBe(true);
    expect(await tiene(duenio)).toBe(true);
    expect(await tiene(colaborador)).toBe(false);
  });

  it("el líder que además es responsable recibe una sola", async () => {
    // Es el caso normal en proyectos chicos, y dos copias del mismo aviso es
    // exactamente lo que hace que la gente deje de mirar la campanita.
    await prisma.project.update({ where: { id: projectId }, data: { ownerId: lider } });
    const titulo = `${marca} una sola copia`;
    await notifyProjectLeads(projectId, { type: "STATUS_CHANGED", title: titulo });

    const suyas = (await nuevas(lider)).filter((n) => n.title === titulo);
    expect(suyas).toHaveLength(1);

    await prisma.project.update({ where: { id: projectId }, data: { ownerId: duenio } });
  });
});
