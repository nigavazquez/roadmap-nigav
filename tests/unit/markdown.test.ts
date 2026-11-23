import { describe, expect, it } from "vitest";
import {
  parseBlocks,
  parseChecklist,
  parseInline,
  toggleChecklistItem,
} from "@/lib/markdown";

describe("parseInline", () => {
  it("reconoce negrita, que es lo más frecuente (319 casos reales)", () => {
    expect(parseInline("hola **mundo** chau")).toEqual([
      { type: "text", value: "hola " },
      { type: "bold", value: "mundo" },
      { type: "text", value: " chau" },
    ]);
  });

  it("reconoce código inline", () => {
    expect(parseInline("usar `lastmodifieddate` acá")).toEqual([
      { type: "text", value: "usar " },
      { type: "code", value: "lastmodifieddate" },
      { type: "text", value: " acá" },
    ]);
  });

  it("el código gana sobre la negrita: un ** dentro de backticks es literal", () => {
    expect(parseInline("`a ** b`")).toEqual([{ type: "code", value: "a ** b" }]);
  });

  it("enlaza sólo http(s); lo demás queda como texto", () => {
    expect(parseInline("[ver](https://x.com)")).toEqual([
      { type: "link", value: "ver", href: "https://x.com" },
    ]);
    // Lo que importa de un href peligroso: que NO se convierta en link y que
    // no se pierda nada del texto original.
    const raw = "[x](javascript:alert(1))";
    const tokens = parseInline(raw);
    expect(tokens.some((t) => t.type === "link")).toBe(false);
    expect(tokens.map((t) => t.value).join("")).toBe(raw);
  });

  it("un asterisco suelto no se interpreta", () => {
    expect(parseInline("2 * 3 = 6")).toEqual([{ type: "text", value: "2 * 3 = 6" }]);
  });
});

describe("parseBlocks", () => {
  it("separa párrafos por línea en blanco", () => {
    const b = parseBlocks("uno\n\ndos");
    expect(b).toHaveLength(2);
    expect(b.every((x) => x.type === "paragraph")).toBe(true);
  });

  it("junta líneas consecutivas en un solo párrafo", () => {
    const b = parseBlocks("una linea\ny su continuación");
    expect(b).toHaveLength(1);
    expect(b[0]).toEqual({
      type: "paragraph",
      content: [{ type: "text", value: "una linea y su continuación" }],
    });
  });

  it("reconoce encabezados con su nivel", () => {
    const b = parseBlocks("## Enfoque");
    expect(b[0]).toEqual({
      type: "heading",
      level: 2,
      content: [{ type: "text", value: "Enfoque" }],
    });
  });

  it("agrupa viñetas seguidas en una sola lista", () => {
    const b = parseBlocks("* uno\n* dos\n* tres");
    expect(b).toHaveLength(1);
    expect(b[0].type).toBe("list");
    if (b[0].type === "list") {
      expect(b[0].ordered).toBe(false);
      expect(b[0].items).toHaveLength(3);
    }
  });

  it("distingue listas numeradas", () => {
    const b = parseBlocks("1. uno\n2. dos");
    expect(b[0].type).toBe("list");
    if (b[0].type === "list") expect(b[0].ordered).toBe(true);
  });

  it("conserva los bloques de código sin interpretarlos", () => {
    const b = parseBlocks("```\nSELECT **1**\n```");
    expect(b[0]).toEqual({ type: "code", value: "SELECT **1**" });
  });

  it("procesa el caso real del tablero", () => {
    const real = [
      "Como tribus Comercial, Ops y Finance necesitamos todas las transacciones.",
      "",
      "## Enfoque",
      "",
      "* Extracción de las tres tablas base (`transaction`, `transactionline`).",
      "* Incremental por `lastmodifieddate` con watermark persistido.",
      "",
      "## Fuera de alcance",
    ].join("\n");
    const b = parseBlocks(real);
    expect(b.map((x) => x.type)).toEqual([
      "paragraph",
      "heading",
      "list",
      "heading",
    ]);
    if (b[2].type === "list") expect(b[2].items).toHaveLength(2);
  });

  it("un texto sin marcas sigue siendo un párrafo", () => {
    expect(parseBlocks("texto plano")).toEqual([
      { type: "paragraph", content: [{ type: "text", value: "texto plano" }] },
    ]);
  });
});

describe("checklist", () => {
  // Así están escritos los 153 criterios del tablero: viñetas comunes.
  const bullets = "- DAG en Airflow\n- Tabla en BigQuery\n- Frecuencia acordada";

  it("lee viñetas comunes como criterios sin cumplir", () => {
    const items = parseChecklist(bullets);
    expect(items).toHaveLength(3);
    expect(items.every((i) => !i.checked)).toBe(true);
    expect(items[0].text).toBe("DAG en Airflow");
  });

  it("respeta las casillas ya marcadas", () => {
    const items = parseChecklist("- [x] hecho\n- [ ] pendiente");
    expect(items.map((i) => i.checked)).toEqual([true, false]);
    expect(items[0].text).toBe("hecho");
  });

  it("tildar convierte la viñeta en casilla sin tocar el resto", () => {
    const out = toggleChecklistItem(bullets, 1, true);
    expect(out).toBe("- DAG en Airflow\n- [x] Tabla en BigQuery\n- Frecuencia acordada");
  });

  it("destildar vuelve la casilla a vacía", () => {
    expect(toggleChecklistItem("- [x] hecho", 0, false)).toBe("- [ ] hecho");
  });

  it("conserva la sangría y el marcador original", () => {
    expect(toggleChecklistItem("  * item", 0, true)).toBe("  * [x] item");
    expect(toggleChecklistItem("1. item", 0, true)).toBe("1. [x] item");
  });

  it("no toca las líneas que no son ítems", () => {
    const text = "## Criterios\n\n- uno\n\ntexto suelto";
    expect(toggleChecklistItem(text, 0, true)).toBe(
      "## Criterios\n\n- [x] uno\n\ntexto suelto"
    );
  });

  it("un índice inexistente deja el texto igual", () => {
    expect(toggleChecklistItem(bullets, 99, true)).toBe(bullets);
  });

  it("el texto sin viñetas no tiene criterios", () => {
    expect(parseChecklist("Todo debe andar bien.")).toEqual([]);
  });
});
