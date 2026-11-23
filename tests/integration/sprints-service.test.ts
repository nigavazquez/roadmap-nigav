// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { generateSprints, deleteSprint } from "@/modules/sprints/service";
import { firstSprintStart } from "@/lib/business";
import { ValidationError } from "@/lib/errors";

/**
 * Generación del calendario de sprints.
 *
 * Los sprints son del área y no de cada squad: la cadencia quincenal es una
 * sola, y tener 26 sprints por squad con las mismas fechas era redundante.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const YEAR = 2094;

async function limpiar() {
  const c = new pg.Client({
    connectionString: process.env.DIRECT_URL,
    ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
  });
  await c.connect();
  await c.query('DELETE FROM "Sprint" WHERE year = $1', [YEAR]);
  await c.query('DELETE FROM "ActivityLog" WHERE "entityType" = $1', ["Sprint"]);
  await c.end();
}

describe.skipIf(!hasDb)("calendario de sprints (DB real)", () => {
  beforeEach(limpiar);
  afterAll(async () => {
    await limpiar();
    await prisma.$disconnect();
  });

  it("genera el año completo con la cadencia quincenal", async () => {
    const r = await generateSprints(YEAR, null);
    expect(r.created).toBeGreaterThan(20);
    expect(r.anchoredTo).toBe("calendario");

    const filas = await prisma.sprint.findMany({
      where: { year: YEAR },
      orderBy: { number: "asc" },
      select: { number: true, name: true, startDate: true },
    });
    expect(filas[0].number).toBe(1);
    expect(filas[0].name).toBe(`Sprint 1 · ${YEAR}`);
    expect(filas[0].startDate.toISOString().slice(0, 10)).toBe(
      firstSprintStart(YEAR).toISOString().slice(0, 10)
    );
    const dias =
      (filas[1].startDate.getTime() - filas[0].startDate.getTime()) / 86_400_000;
    expect(dias).toBe(14);
  });

  it("es re-ejecutable: la segunda corrida no crea nada", async () => {
    await generateSprints(YEAR, null);
    const r = await generateSprints(YEAR, null);
    expect(r.created).toBe(0);
    expect(r.skipped).toBeGreaterThan(20);
  });

  it("un calendario por año, sin numeración por squad", async () => {
    /*
      El punto del cambio: antes cada squad tenía su Sprint 1. Ahora hay uno
      solo, y la restricción de unicidad es por (año, número).
    */
    await generateSprints(YEAR, null);
    const filas = await prisma.sprint.findMany({
      where: { year: YEAR },
      select: { number: true },
    });
    expect(new Set(filas.map((f) => f.number)).size).toBe(filas.length);
  });

  it("se ancla a lo que ya existe en vez de renumerar", async () => {
    // Un sprint "importado" cuya serie arranca una semana después del calendario.
    const ancla = new Date(firstSprintStart(YEAR).getTime() + 7 * 86_400_000);
    const inicioTres = new Date(ancla.getTime() + 28 * 86_400_000);
    await prisma.sprint.create({
      data: {
        year: YEAR,
        number: 3,
        name: `Sprint 3 · ${YEAR}`,
        startDate: inicioTres,
        endDate: new Date(inicioTres.getTime() + 13 * 86_400_000),
        externalSource: "ado",
        externalId: `zzz-${YEAR}`,
      },
    });

    const r = await generateSprints(YEAR, null);
    expect(r.anchoredTo).toBe("sprints existentes");

    const uno = await prisma.sprint.findFirstOrThrow({
      where: { year: YEAR, number: 1 },
    });
    expect(uno.startDate.toISOString()).toBe(ancla.toISOString());
    // El importado conserva su número y sus fechas.
    const tres = await prisma.sprint.findFirstOrThrow({
      where: { year: YEAR, number: 3 },
    });
    expect(tres.externalSource).toBe("ado");
  });

  it("un sprint vacío se elimina", async () => {
    await generateSprints(YEAR, null);
    const s = await prisma.sprint.findFirstOrThrow({
      where: { year: YEAR, number: 1 },
    });
    await deleteSprint(s.id, null);
    expect(await prisma.sprint.findFirst({ where: { id: s.id } })).toBeNull();
  });

  it("rechaza un año fuera de rango", async () => {
    await expect(generateSprints(1990, null)).rejects.toThrow(ValidationError);
  });
});
