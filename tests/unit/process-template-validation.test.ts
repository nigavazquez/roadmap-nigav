import { describe, expect, it } from "vitest";
import {
  validateTemplate,
  type TemplateInput,
  type TemplateNodeInput,
} from "@/modules/process-templates/validation";
import { MAX_SUBTASKS } from "@/config/tasks";

/** Una plantilla mínima y válida, para partir de algo que pasa. */
function base(nodes: TemplateNodeInput[]): TemplateInput {
  return { tribe: "Product", name: "NPI", nodes };
}

const fase = (key: string, name = key): TemplateNodeInput => ({
  key,
  kind: "PHASE",
  parentKey: null,
  name,
});

const tarea = (
  key: string,
  parentKey: string,
  extra: Partial<TemplateNodeInput> = {}
): TemplateNodeInput => ({
  key,
  kind: "TASK",
  parentKey,
  name: key,
  ...extra,
});

const codes = (input: TemplateInput) => validateTemplate(input).map((i) => i.code);

describe("validateTemplate: lo que pasa", () => {
  it("acepta una plantilla bien formada", () => {
    const issues = validateTemplate(
      base([
        fase("kickoff", "KICKOFF"),
        tarea("wishlist", "kickoff"),
        tarea("bc1", "kickoff", { dependsOn: ["wishlist"] }),
        { key: "bc1a", kind: "SUBTASK", parentKey: "bc1", name: "BC draft" },
      ])
    );
    expect(issues).toEqual([]);
  });

  it("acepta dos tareas que dependen de la misma predecesora", () => {
    // Trabajo en paralelo: no es un ciclo ni un conflicto.
    expect(
      codes(
        base([
          fase("f"),
          tarea("a", "f"),
          tarea("b", "f", { dependsOn: ["a"] }),
          tarea("c", "f", { dependsOn: ["a"] }),
        ])
      )
    ).toEqual([]);
  });
});

describe("validateTemplate: jerarquía", () => {
  it("rechaza una tarea de primer nivel que no cuelga de una fase", () => {
    expect(codes(base([tarea("suelta", "")]))).toContain("TAREA_SIN_FASE");
  });

  it("rechaza una tarea colgada de otra tarea en vez de una fase", () => {
    expect(
      codes(base([fase("f"), tarea("a", "f"), tarea("b", "a")]))
    ).toContain("TAREA_SIN_FASE");
  });

  it("rechaza una subtarea colgada de otra subtarea", () => {
    const issues = codes(
      base([
        fase("f"),
        tarea("a", "f"),
        { key: "s1", kind: "SUBTASK", parentKey: "a", name: "s1" },
        { key: "s2", kind: "SUBTASK", parentKey: "s1", name: "s2" },
      ])
    );
    expect(issues).toContain("SUBTAREA_MAL_COLGADA");
  });

  it("rechaza una fase que cuelga de algo", () => {
    expect(
      codes(
        base([
          fase("f"),
          { key: "f2", kind: "PHASE", parentKey: "f", name: "f2" },
        ])
      )
    ).toContain("FASE_CON_PADRE");
  });

  it("rechaza pasar el tope de hermanas", () => {
    const subs: TemplateNodeInput[] = Array.from(
      { length: MAX_SUBTASKS + 1 },
      (_, i) => ({
        key: `s${i}`,
        kind: "SUBTASK" as const,
        parentKey: "a",
        name: `s${i}`,
      })
    );
    expect(
      codes(base([fase("f"), tarea("a", "f"), ...subs]))
    ).toContain("DEMASIADAS_HERMANAS");
  });

  it("acepta exactamente el tope", () => {
    const subs: TemplateNodeInput[] = Array.from(
      { length: MAX_SUBTASKS },
      (_, i) => ({
        key: `s${i}`,
        kind: "SUBTASK" as const,
        parentKey: "a",
        name: `s${i}`,
      })
    );
    expect(codes(base([fase("f"), tarea("a", "f"), ...subs]))).toEqual([]);
  });

  it("señala un padre que no existe", () => {
    expect(codes(base([fase("f"), tarea("a", "fantasma")]))).toContain(
      "PADRE_INEXISTENTE"
    );
  });

  it("señala claves duplicadas", () => {
    expect(
      codes(base([fase("f"), tarea("a", "f"), tarea("a", "f")]))
    ).toContain("CLAVE_DUPLICADA");
  });
});

describe("validateTemplate: ramificación por destino", () => {
  it("rechaza una etapa por destino que además declara subtareas", () => {
    // La rama ocupa el único nivel de subtarea: no pueden convivir.
    expect(
      codes(
        base([
          fase("f"),
          tarea("cert", "f", { perDestination: true }),
          { key: "s", kind: "SUBTASK", parentKey: "cert", name: "s" },
        ])
      )
    ).toContain("RAMA_CON_SUBTAREAS");
  });

  it("acepta una etapa por destino sin subtareas", () => {
    expect(
      codes(
        base([
          fase("f"),
          tarea("eta", "f", {
            perDestination: true,
            destinations: [
              { destination: "ARG", applies: true, durationDays: 75 },
              { destination: "MEX", applies: true, durationDays: 55 },
              { destination: "COL", applies: true, durationDays: 66 },
            ],
          }),
        ])
      )
    ).toEqual([]);
  });

  it("rechaza un destino que no está en el catálogo", () => {
    expect(
      codes(
        base([
          fase("f"),
          tarea("cert", "f", {
            perDestination: true,
            destinations: [{ destination: "BRA", applies: true }],
          }),
        ])
      )
    ).toContain("DESTINO_DESCONOCIDO");
  });

  it("rechaza el mismo destino declarado dos veces", () => {
    expect(
      codes(
        base([
          fase("f"),
          tarea("cert", "f", {
            perDestination: true,
            destinations: [
              { destination: "ARG", applies: true },
              { destination: "ARG", applies: false },
            ],
          }),
        ])
      )
    ).toContain("DESTINO_DUPLICADO");
  });
});

describe("validateTemplate: dependencias", () => {
  it("señala una dependencia contra un nodo inexistente", () => {
    expect(
      codes(base([fase("f"), tarea("a", "f", { dependsOn: ["fantasma"] })]))
    ).toContain("DEPENDENCIA_INEXISTENTE");
  });

  it("señala una tarea que depende de sí misma", () => {
    expect(
      codes(base([fase("f"), tarea("a", "f", { dependsOn: ["a"] })]))
    ).toContain("DEPENDENCIA_DE_SI_MISMA");
  });

  it("detecta el ciclo real del NPI: artworks → render → muestra → artworks", () => {
    // Tal como está escrito el SOP: los artworks finales necesitan el render,
    // el render necesita la muestra de preproducción, y la muestra necesita los
    // artworks finales aprobados. El cronograma lo resuelve en silencio; acá
    // tiene que salir a la luz.
    const issues = validateTemplate(
      base([
        fase("eng"),
        tarea("render", "eng", { dependsOn: ["muestra"] }),
        tarea("artworks", "eng", { dependsOn: ["render"] }),
        tarea("muestra", "eng", { dependsOn: ["artworks"] }),
      ])
    );
    const ciclo = issues.find((i) => i.code === "CICLO");
    expect(ciclo).toBeDefined();
    expect(ciclo!.cycle).toHaveLength(3);
    expect(new Set(ciclo!.cycle)).toEqual(
      new Set(["render", "artworks", "muestra"])
    );
    expect(ciclo!.message).toContain("bite their own tail");
  });

  it("reporta un ciclo una sola vez, no una por nodo", () => {
    const issues = validateTemplate(
      base([
        fase("f"),
        tarea("a", "f", { dependsOn: ["c"] }),
        tarea("b", "f", { dependsOn: ["a"] }),
        tarea("c", "f", { dependsOn: ["b"] }),
      ])
    );
    expect(issues.filter((i) => i.code === "CICLO")).toHaveLength(1);
  });

  it("no confunde un diamante con un ciclo", () => {
    // a → b y a → c, los dos → d. Es paralelismo que converge, no un lazo.
    expect(
      codes(
        base([
          fase("f"),
          tarea("a", "f"),
          tarea("b", "f", { dependsOn: ["a"] }),
          tarea("c", "f", { dependsOn: ["a"] }),
          tarea("d", "f", { dependsOn: ["b", "c"] }),
        ])
      )
    ).toEqual([]);
  });
});

describe("validateTemplate: tribu", () => {
  it("exige que haya tribu", () => {
    expect(codes({ tribe: "  ", name: "NPI", nodes: [fase("f")] })).toContain(
      "TRIBE_VACIA"
    );
  });

  it("no juzga cuál es válida: eso necesita base", () => {
    // `Squad.tribes` admite texto libre, así que una tribu fuera del catálogo
    // curado puede ser real. Quién existe lo resuelve el servicio, que puede
    // mirar los squads además de la lista.
    expect(codes({ tribe: "Una tribu rara", name: "X", nodes: [fase("f")] })).toEqual([]);
  });
});
