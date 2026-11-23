import { describe, expect, it } from "vitest";
import { MAX_TAG_NAME } from "@/config/tasks";
import {
  isUsableTagName,
  parseTagNames,
  tagDisplayName,
  tagSlug,
} from "@/lib/tags";

describe("tagSlug", () => {
  it("es el mismo para las grafías de una misma palabra", () => {
    // Es lo que hace que el catálogo no se parta en tres al tipear libre.
    expect(tagSlug("Deuda Técnica")).toBe("deuda-tecnica");
    expect(tagSlug("deuda tecnica")).toBe("deuda-tecnica");
    expect(tagSlug("  Deuda   TÉCNICA ")).toBe("deuda-tecnica");
  });

  it("no deja guiones colgando en los bordes", () => {
    expect(tagSlug("· seguridad ·")).toBe("seguridad");
    expect(tagSlug("(bug)")).toBe("bug");
  });

  it("un nombre sin nada aprovechable no deja slug", () => {
    expect(tagSlug("—")).toBe("");
    expect(tagSlug("   ")).toBe("");
  });
});

describe("tagDisplayName", () => {
  it("conserva mayúsculas y acentos: es lo que se muestra", () => {
    expect(tagDisplayName("  Deuda   Técnica ")).toBe("Deuda Técnica");
  });

  it("recorta al máximo del catálogo", () => {
    expect(tagDisplayName("x".repeat(200))).toHaveLength(MAX_TAG_NAME);
  });
});

describe("isUsableTagName", () => {
  it("distingue una palabra de un puñado de símbolos", () => {
    expect(isUsableTagName("seguridad")).toBe(true);
    expect(isUsableTagName("··")).toBe(false);
  });
});

describe("parseTagNames", () => {
  it("colapsa las repetidas y respeta el orden en que llegaron", () => {
    expect(parseTagNames(["Seguridad", "deuda", "SEGURIDAD"])).toEqual([
      { name: "Seguridad", slug: "seguridad" },
      { name: "deuda", slug: "deuda" },
    ]);
  });

  it("descarta lo que no deja slug sin perder el resto", () => {
    // Quien pegó una lista con una coma de más no tiene por qué perder las
    // etiquetas buenas.
    expect(parseTagNames(["seguridad", "", "—", "bug"])).toEqual([
      { name: "seguridad", slug: "seguridad" },
      { name: "bug", slug: "bug" },
    ]);
  });

  it("sin nada utilizable devuelve una lista vacía", () => {
    expect(parseTagNames(["", " ", "··"])).toEqual([]);
  });
});
