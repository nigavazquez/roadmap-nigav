/**
 * La detección de duplicados, calibrada contra la planilla real.
 *
 * Los dos casos que importan están los dos en la hoja del Q3: títulos repetidos
 * literalmente —`API MP to BQ` aparece cuatro veces, `NS to BQ` tres— y dos
 * pedidos que comparten identificador (`W-056`) pero son trabajos distintos:
 * `/orders/ full endpoint` y `/items/ full endpoint (listing data)`.
 */
import { describe, expect, it } from "vitest";
import {
  DUPLICATE_THRESHOLD,
  findDuplicates,
  normalize,
  similarity,
} from "@/lib/similarity";

describe("normalización", () => {
  it("saca acentos, puntuación y espacios de más", () => {
    expect(normalize("  Integración  SALES-FORCE / NetSuite ")).toBe(
      "integracion sales force netsuite"
    );
  });

  it("las siglas pegadas a puntuación sobreviven", () => {
    expect(normalize("P&P")).toBe("p p");
    expect(normalize("/orders/ full endpoint")).toBe("orders full endpoint");
  });
});

describe("parecido", () => {
  it("el mismo título da 1", () => {
    expect(similarity("API MP to BQ", "API MP to BQ")).toBe(1);
  });

  it("dos títulos vacíos no se parecen", () => {
    expect(similarity("", "")).toBe(0);
    expect(similarity("  ", "algo")).toBe(0);
  });

  it("los repetidos reales de la planilla quedan por encima del umbral", () => {
    expect(similarity("API MP to BQ", "API MP to BQ")).toBeGreaterThan(
      DUPLICATE_THRESHOLD
    );
    expect(similarity("NS to BQ", "NS  to  BQ")).toBeGreaterThan(
      DUPLICATE_THRESHOLD
    );
  });

  it("dos pedidos distintos con forma parecida quedan por debajo", () => {
    /*
      Comparten el identificador W-056 en la hoja y son dos trabajos separados.
      Si esto diera por encima del umbral, el aviso de duplicado se volvería
      ruido y la gente lo confirmaría sin leerlo.
    */
    const score = similarity(
      "/orders/ full endpoint",
      "/items/ full endpoint (listing data)"
    );
    expect(score).toBeLessThan(DUPLICATE_THRESHOLD);
  });
});

describe("candidatos a duplicado", () => {
  const ronda = [
    { id: "W-072", title: "API MP to BQ", problem: "Traer pagos a BigQuery" },
    { id: "W-056", title: "/orders/ full endpoint", problem: "Endpoint de órdenes" },
    { id: "W-009", title: "Winners", problem: "Edge cases reportados" },
  ];
  const leer = (i: (typeof ronda)[number]) => i;

  it("encuentra el repetido y lo pone primero", () => {
    const encontrados = findDuplicates(
      { title: "API MP to BQ", problem: "Pagos a BigQuery" },
      ronda,
      leer
    );
    expect(encontrados.length).toBeGreaterThan(0);
    expect(encontrados[0].item.id).toBe("W-072");
  });

  it("un pedido nuevo de verdad no dispara el aviso", () => {
    expect(
      findDuplicates(
        { title: "Conciliación de fletes con el 3PL", problem: "Diferencias mensuales" },
        ronda,
        leer
      )
    ).toEqual([]);
  });

  it("el parecido se mide también sobre el problema", () => {
    const encontrados = findDuplicates(
      { title: "Otro nombre", problem: "Traer pagos a BigQuery" },
      ronda,
      leer
    );
    expect(encontrados.map((c) => c.item.id)).toContain("W-072");
  });
});
