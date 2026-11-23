// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { listProjects } from "@/modules/projects/queries";
import { listRisks } from "@/modules/risks/queries";

const hasDb = Boolean(process.env.DATABASE_URL);
const tag = `ZZZSCOPE-${Date.now()}`;
const ids: {
  squadA?: string;
  squadB?: string;
  roadmapA?: string;
  projectA?: string;
  riskA?: string;
} = {};

describe.skipIf(!hasDb)("squad scope · integración", () => {
  beforeAll(async () => {
    const a = await prisma.squad.create({ data: { name: `${tag}-A`, tribes: ["T"] } });
    const b = await prisma.squad.create({ data: { name: `${tag}-B`, tribes: ["T"] } });
    ids.squadA = a.id;
    ids.squadB = b.id;
    const rA = await prisma.roadmap.create({
      data: { name: `${tag}-RA`, year: 2098, quarter: "Q1", squadId: a.id },
    });
    ids.roadmapA = rA.id;
    const pA = await prisma.project.create({
      data: { roadmapId: rA.id, name: `${tag}-PA` },
    });
    ids.projectA = pA.id;
    const riskA = await prisma.risk.create({
      data: {
        projectId: pA.id,
        title: `${tag}-Risk`,
        probability: "LOW",
        impact: "LOW",
        level: "LOW",
      },
    });
    ids.riskA = riskA.id;
  });

  afterAll(async () => {
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    if (ids.riskA) await c.query('DELETE FROM "Risk" WHERE id=$1', [ids.riskA]);
    if (ids.projectA) await c.query('DELETE FROM "Project" WHERE id=$1', [ids.projectA]);
    if (ids.roadmapA) await c.query('DELETE FROM "Roadmap" WHERE id=$1', [ids.roadmapA]);
    if (ids.squadA) await c.query('DELETE FROM "Squad" WHERE id=$1', [ids.squadA]);
    if (ids.squadB) await c.query('DELETE FROM "Squad" WHERE id=$1', [ids.squadB]);
    await c.end();
    await prisma.$disconnect();
  });

  it("listProjects filtra por squad", async () => {
    const inA = await listProjects({ squadIds: [ids.squadA!] });
    expect(inA.some((p) => p.id === ids.projectA)).toBe(true);
    const inB = await listProjects({ squadIds: [ids.squadB!] });
    expect(inB.some((p) => p.id === ids.projectA)).toBe(false);
  });

  it("listRisks filtra por squad (task-level: Risk → Project → Roadmap → Squad)", async () => {
    const inA = await listRisks({ squadIds: [ids.squadA!] });
    expect(inA.some((r) => r.id === ids.riskA)).toBe(true);
    const inB = await listRisks({ squadIds: [ids.squadB!] });
    expect(inB.some((r) => r.id === ids.riskA)).toBe(false);
  });

  it("colisión task-level: roadmapId + alcance coexisten en listRisks", async () => {
    // Ambos coinciden → el riesgo aparece (roadmapId y alcance conviven dentro de `project`).
    const match = await listRisks({ roadmapId: ids.roadmapA, squadIds: [ids.squadA!] });
    expect(match.some((r) => r.id === ids.riskA)).toBe(true);
    // squad distinto → el filtro de squad no se pierde: el riesgo no aparece.
    const noMatch = await listRisks({ roadmapId: ids.roadmapA, squadIds: [ids.squadB!] });
    expect(noMatch.some((r) => r.id === ids.riskA)).toBe(false);
  });

  it("colisión: roadmapId + alcance aplican ambos filtros sin perderse ninguno", async () => {
    // Caso positivo: roadmapA pertenece a squadA → projectA debe aparecer.
    const match = await listProjects({ roadmapId: ids.roadmapA, squadIds: [ids.squadA!] });
    expect(match.some((p) => p.id === ids.projectA)).toBe(true);

    // Caso negativo: roadmapA pertenece a squadA, pero filtramos por squadB
    // → el filtro de squad se aplica por encima del roadmapId, projectA no aparece.
    const noMatch = await listProjects({ roadmapId: ids.roadmapA, squadIds: [ids.squadB!] });
    expect(noMatch.some((p) => p.id === ids.projectA)).toBe(false);
  });
});
