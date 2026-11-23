/**
 * Las reglas del embudo de demanda, probadas contra la planilla real con la que
 * se cargó el Q3.
 *
 * Los casos no son inventados: los identificadores, los títulos y las
 * dependencias que aparecen acá están en esa hoja, y son justamente los que el
 * proceso anterior no supo manejar.
 */
import { describe, expect, it } from "vitest";
import {
  demandPriority,
  demandScore,
  estimationGapNeedsReason,
  hasDeclaredImpact,
  isUnevaluated,
} from "@/lib/business";
import {
  IMPACT_LABELS,
  URGENCY_LABELS,
  resolveTribe,
  isCaptureOpen,
} from "@/config/demand";
import { resolveArea } from "@/config/areas";
import type { ImpactName, UrgencyName } from "@/config/demand";

describe("puntaje y prioridad", () => {
  it("las nueve combinaciones dan el puntaje esperado", () => {
    const esperado: Record<string, number> = {
      "HIGH|HIGH": 6,
      "HIGH|MEDIUM": 5,
      "HIGH|LOW": 4,
      "MEDIUM|HIGH": 5,
      "MEDIUM|MEDIUM": 4,
      "MEDIUM|LOW": 3,
      "LOW|HIGH": 4,
      "LOW|MEDIUM": 3,
      "LOW|LOW": 2,
    };
    for (const impacto of Object.keys(IMPACT_LABELS) as ImpactName[]) {
      for (const urgencia of Object.keys(URGENCY_LABELS) as UrgencyName[]) {
        expect(demandScore(impacto, urgencia), `${impacto}|${urgencia}`).toBe(
          esperado[`${impacto}|${urgencia}`]
        );
      }
    }
  });

  it("P1 con 5 o 6, P2 con 3 o 4, P3 con 2", () => {
    expect(demandPriority(6)).toBe("P1");
    expect(demandPriority(5)).toBe("P1");
    expect(demandPriority(4)).toBe("P2");
    expect(demandPriority(3)).toBe("P2");
    expect(demandPriority(2)).toBe("P3");
  });

  it("una evaluación a medias no tiene puntaje ni prioridad", () => {
    expect(demandScore("HIGH", null)).toBeNull();
    expect(demandScore(null, "HIGH")).toBeNull();
    expect(demandPriority(demandScore("HIGH", null))).toBeNull();
    expect(isUnevaluated({ impact: "HIGH", urgency: null })).toBe(true);
    expect(isUnevaluated({ impact: "LOW", urgency: "LOW" })).toBe(false);
  });

  it("sin evaluar no es cero: la planilla los confundía", () => {
    /*
      Cuarenta y seis filas de la hoja del Q3 tienen Score 0 sin tener impacto ni
      urgencia. Cero y "todavía nadie lo miró" son cosas distintas, y ésta es la
      línea que las separa.
    */
    expect(demandScore(null, null)).toBeNull();
    expect(demandScore("LOW", "LOW")).toBe(2);
  });
});

describe("impacto declarado", () => {
  it("un OKR o un KPI alcanzan", () => {
    expect(
      hasDeclaredImpact({ okrRef: "FIN O2 KR3", kpiNote: null })
    ).toBe(true);
    expect(
      hasDeclaredImpact({ okrRef: null, kpiNote: "Uptime / Deuda Técnica" })
    ).toBe(true);
  });

  it("sin ninguno de los dos, el pedido queda sin impacto", () => {
    expect(hasDeclaredImpact({ okrRef: null, kpiNote: null })).toBe(false);
    expect(hasDeclaredImpact({ okrRef: "  ", kpiNote: "" })).toBe(false);
  });
});

describe("catálogos", () => {
  it("las seis grafías de tribu de la planilla se resuelven", () => {
    expect(resolveTribe("Plataforma")).toBe("Platforms");
    expect(resolveTribe("Revenue & Growth + Digital Product")).toBe(
      "Revenue&Growth and Digital Products"
    );
    expect(resolveTribe("Finance & ERP")).toBe("Finance&ERP");
    expect(resolveTribe("Operations")).toBe("Operations");
    expect(resolveTribe("Planning")).toBe("Planning");
    expect(resolveTribe("Producto")).toBe("Product");
  });

  it("una tribu que no está en el catálogo no se adivina", () => {
    expect(resolveTribe("Plataformas")).toBeNull();
    expect(resolveTribe("")).toBeNull();
  });

  it("el área en castellano y la mal escrita se resuelven", () => {
    expect(resolveArea("Finanzas")).toBe("Finance");
    expect(resolveArea("Devops")).toBe("DevOps");
    expect(resolveArea("Warehouse & logistic")).toBe("Warehouse & Logistic");
    expect(resolveArea("CEO")).toBe("CEO");
    expect(resolveArea("Ventas")).toBeNull();
  });

  it("sólo con la carga abierta se pueden tocar los pedidos", () => {
    expect(isCaptureOpen("CAPTURING")).toBe(true);
    expect(isCaptureOpen("PRIORITIZING")).toBe(false);
    expect(isCaptureOpen("ESTIMATING")).toBe(false);
    expect(isCaptureOpen("CLOSED")).toBe(false);
  });
});

describe("brecha de estimación", () => {
  it("el doble o la mitad exigen explicación", () => {
    expect(estimationGapNeedsReason(40, 20)).toBe(true);
    expect(estimationGapNeedsReason(10, 20)).toBe(true);
    expect(estimationGapNeedsReason(30, 20)).toBe(false);
    expect(estimationGapNeedsReason(20, 20)).toBe(false);
  });

  it("sin propuesta del agente no hay brecha que justificar", () => {
    expect(estimationGapNeedsReason(40, null)).toBe(false);
    expect(estimationGapNeedsReason(40, 0)).toBe(false);
  });
});
