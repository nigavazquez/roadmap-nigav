// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "@/lib/prisma";
import { TOOLS } from "@mcp/tools";
import * as rounds from "@/modules/wishlist-rounds/service";

/**
 * Las tools de wishlist del servidor MCP.
 *
 * Lo que fijan, sobre todo: que **el aviso de duplicado frene la escritura** en
 * vez de avisar después. Cargar por conversación es justamente donde nadie mira
 * si el pedido ya está —el asistente no recuerda lo que cargó la semana pasada—
 * y en la planilla de la que viene este proceso el mismo pedido figura hasta
 * cuatro veces.
 */
const hasDb = Boolean(process.env.DATABASE_URL);
const marca = `ZZZMCPWL-${Date.now()}`;
const TRIBU = "Platforms";

const run = (name: string, args: Record<string, unknown> = {}) => {
  const tool = TOOLS.find((t) => t.name === name)!;
  return tool.run(args) as Promise<never>;
};

describe.skipIf(!hasDb)("MCP · embudo de demanda (DB real)", () => {
  let actorId = "";
  let roundId = "";

  beforeAll(async () => {
    const squad = await prisma.squad.create({
      data: { name: `${marca}-squad`, tribes: [TRIBU] },
    });
    const actor = await prisma.user.create({
      data: {
        email: `${marca}@example.com`,
        name: marca,
        role: "TECHNICAL_LEAD",
        squadId: squad.id,
      },
    });
    actorId = actor.id;
    process.env.ROADMAP_MCP_USER = actor.email;

    const round = await rounds.openRound(
      { tribe: TRIBU, year: 2097, quarter: "Q4" },
      actorId
    );
    roundId = round.id;
  });

  afterAll(async () => {
    delete process.env.ROADMAP_MCP_USER;
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "WishlistItem" WHERE "roundId" = $1', [roundId]);
    await c.query('DELETE FROM "WishlistRound" WHERE id = $1', [roundId]);
    await c.query('DELETE FROM "ActivityLog" WHERE "actorId" = $1', [actorId]);
    await c.query('DELETE FROM "User" WHERE id = $1', [actorId]);
    await c.query('DELETE FROM "Squad" WHERE name = $1', [`${marca}-squad`]);
    await c.end();
    await prisma.$disconnect();
  });

  it("la ronda abierta aparece en el listado", async () => {
    const out = (await run("list_wishlist_rounds", { openOnly: true })) as {
      rounds: { id: string; capturaAbierta: boolean; tribe: string }[];
    };
    const mia = out.rounds.find((r) => r.id === roundId);
    expect(mia?.capturaAbierta).toBe(true);
    expect(mia?.tribe).toBe(TRIBU);
  });

  it("un pedido nuevo se crea sin pedir confirmación", async () => {
    const out = (await run("capture_wishlist_item", {
      title: `${marca} conciliación de fletes con el 3PL`,
      problem: "Las diferencias mensuales se revisan a mano",
      tribe: TRIBU,
      requesterArea: "Finance",
    })) as { creado: boolean; code: string; score: number | null };

    expect(out.creado).toBe(true);
    expect(out.code).toMatch(/^W-\d{4}$/);
    // Sin impacto ni urgencia no hay puntaje: sin evaluar no es evaluado en bajo.
    expect(out.score).toBeNull();
  });

  it("un pedido parecido NO se escribe: devuelve los candidatos", async () => {
    const out = (await run("capture_wishlist_item", {
      title: `${marca} conciliación de fletes con el 3PL`,
      problem: "Las diferencias mensuales se revisan a mano",
      tribe: TRIBU,
      requesterArea: "Finance",
    })) as {
      creado: boolean;
      motivo: string;
      parecidos: { code: string; score: number }[];
    };

    expect(out.creado).toBe(false);
    expect(out.motivo).toMatch(/duplicado/i);
    expect(out.parecidos.length).toBeGreaterThan(0);
    expect(out.parecidos[0].score).toBeGreaterThan(0.45);

    const total = await prisma.wishlistItem.count({ where: { roundId } });
    expect(total).toBe(1); // no escribió nada
  });

  it("con la confirmación explícita sí lo crea", async () => {
    const out = (await run("capture_wishlist_item", {
      title: `${marca} conciliación de fletes con el 3PL`,
      problem: "Las diferencias mensuales se revisan a mano",
      tribe: TRIBU,
      requesterArea: "Finance",
      confirmarNoEsDuplicado: true,
    })) as { creado: boolean };

    expect(out.creado).toBe(true);
    expect(await prisma.wishlistItem.count({ where: { roundId } })).toBe(2);
  });

  it("curar calcula el puntaje y no acepta que se lo manden", async () => {
    const item = await prisma.wishlistItem.findFirstOrThrow({
      where: { roundId },
    });
    const out = (await run("triage_wishlist_item", {
      id: item.id,
      impact: "HIGH",
      urgency: "MEDIUM",
      // Mandar un puntaje no hace nada: la tool no lo acepta en su esquema.
      score: 99,
    })) as { score: number; priority: string };

    expect(out.score).toBe(5);
    expect(out.priority).toBe("P1");
  });

  it("el listado distingue lo que no declara impacto", async () => {
    const out = (await run("list_wishlist", { roundId, limit: 100 })) as {
      items: { sinImpactoDeclarado: boolean }[];
    };
    expect(out.items.every((i) => i.sinImpactoDeclarado)).toBe(true);
  });

  it("una tribu fuera del alcance devuelve vacío, no error", async () => {
    const out = (await run("list_wishlist", { tribe: "Finance&ERP" })) as {
      total: number;
      items: unknown[];
    };
    expect(out.total).toBe(0);
    expect(out.items).toEqual([]);
  });

  it("con la carga cerrada el alta se rechaza diciendo por qué", async () => {
    await rounds.closeRound(roundId, actorId);
    await expect(
      run("capture_wishlist_item", {
        title: `${marca} llega tarde`,
        problem: "después del cierre",
        tribe: TRIBU,
        requesterArea: "CEO",
        confirmarNoEsDuplicado: true,
      })
    ).rejects.toThrow(/no open intake round/i);
  });
});
