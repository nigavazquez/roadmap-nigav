import { describe, expect, it } from "vitest";
import { splitBySquad } from "@/lib/people";

const gente = [
  { id: "1", name: "Ana", email: "ana@d.com", squadId: "sq_a" },
  { id: "2", name: "Beto", email: "beto@d.com", squadId: "sq_a" },
  { id: "3", name: null, email: "caro@d.com", squadId: "sq_b" },
  { id: "4", name: "Dani", email: "dani@d.com", squadId: null },
];

describe("splitBySquad", () => {
  it("adelanta a los del squad y deja al resto para la búsqueda", () => {
    const { members, others } = splitBySquad(gente, "sq_a");
    expect(members.map((o) => o.label)).toEqual(["Ana", "Beto"]);
    expect(others.map((o) => o.label)).toEqual(["caro@d.com", "Dani"]);
  });

  it("sin nombre muestra el email", () => {
    const { members } = splitBySquad(gente, "sq_b");
    expect(members).toEqual([{ value: "3", label: "caro@d.com" }]);
  });

  it("si el squad no tiene a nadie, muestra a todos y sin encabezado", () => {
    // El padrón puede no tener squad cargado: una lista corta vacía con todos
    // escondidos detrás de la búsqueda sería peor que la lista larga.
    const { members, others, squadLabel } = splitBySquad(gente, "sq_vacio");
    expect(members).toHaveLength(4);
    expect(others).toEqual([]);
    expect(squadLabel("Cloud")).toBeUndefined();
  });

  it("sin squad activo tampoco prioriza a nadie", () => {
    const { members, others } = splitBySquad(gente, null);
    expect(members).toHaveLength(4);
    expect(others).toEqual([]);
  });

  it("con squad poblado, el encabezado es su nombre", () => {
    expect(splitBySquad(gente, "sq_a").squadLabel("Cloud")).toBe("Cloud");
  });
});
