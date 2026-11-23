import { describe, expect, it } from "vitest";
import {
  isProjectKey,
  nextFreeKey,
  projectKeyFromName,
} from "@/lib/task-code";

describe("projectKeyFromName", () => {
  it("toma los primeros cuatro alfanuméricos en mayúscula", () => {
    expect(projectKeyFromName("Plataforma de Datos")).toBe("PLAT");
  });

  it("saca los acentos en vez de descartar la letra", () => {
    // Sin normalizar, la Ó se caería con el resto de lo no alfanumérico y
    // "Gestión" daría GESTI → GEST igual, pero "Ópera" daría PERA.
    expect(projectKeyFromName("Ópera de datos")).toBe("OPER");
  });

  it("ignora guiones, espacios y símbolos", () => {
    expect(projectKeyFromName("platform-standards — Gobernanza")).toBe("PLAT");
  });

  it("cae en PRJ cuando el nombre no aporta ni dos caracteres", () => {
    expect(projectKeyFromName("—")).toBe("PRJ");
    expect(projectKeyFromName("A")).toBe("PRJ");
    expect(projectKeyFromName("")).toBe("PRJ");
  });

  it("un nombre corto de dos caracteres alcanza", () => {
    expect(projectKeyFromName("BI")).toBe("BI");
  });

  it("lo que devuelve siempre es una clave válida", () => {
    for (const name of ["Plataforma de Datos", "Ópera", "—", "BI", "9 de Julio"]) {
      expect(isProjectKey(projectKeyFromName(name))).toBe(true);
    }
  });
});

describe("nextFreeKey", () => {
  it("sin competencia devuelve la raíz sola", () => {
    expect(nextFreeKey("PLAT", [])).toBe("PLAT");
    expect(nextFreeKey("PLAT", ["DATA", "BI"])).toBe("PLAT");
  });

  it("el sufijo arranca en 2: la primera es la raíz", () => {
    expect(nextFreeKey("PLAT", ["PLAT"])).toBe("PLAT2");
  });

  it("salta los sufijos ya tomados", () => {
    expect(nextFreeKey("PLAT", ["PLAT", "PLAT2", "PLAT3"])).toBe("PLAT4");
  });

  it("lo que devuelve entra en el formato de clave", () => {
    const tomadas = Array.from({ length: 40 }, (_, i) =>
      i === 0 ? "PLAT" : `PLAT${i + 1}`
    );
    expect(isProjectKey(nextFreeKey("PLAT", tomadas))).toBe(true);
  });
});

describe("isProjectKey", () => {
  it("acepta de 2 a 8 alfanuméricos en mayúscula", () => {
    expect(isProjectKey("BI")).toBe(true);
    expect(isProjectKey("PLAT12")).toBe(true);
    expect(isProjectKey("ABCDEFGH")).toBe(true);
  });

  it("rechaza lo que no se puede decir en voz alta como prefijo", () => {
    expect(isProjectKey("P")).toBe(false);
    expect(isProjectKey("ABCDEFGHI")).toBe(false);
    expect(isProjectKey("plat")).toBe(false);
    expect(isProjectKey("PL AT")).toBe(false);
    expect(isProjectKey("PL-AT")).toBe(false);
    expect(isProjectKey("")).toBe(false);
  });
});
