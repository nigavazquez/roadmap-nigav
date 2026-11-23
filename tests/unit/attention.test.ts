import { describe, expect, it } from "vitest";
import {
  attentionStatus,
  isFront,
  ktloHours,
  ktloShare,
  median,
  wipSemaphore,
  type FrontCandidate,
} from "@/lib/business";

describe("wipSemaphore", () => {
  it("con el tope por defecto: hasta 2 verde, 3 ámbar, más de 3 rojo", () => {
    expect(wipSemaphore(0, 3)).toBe("GREEN");
    expect(wipSemaphore(2, 3)).toBe("GREEN");
    expect(wipSemaphore(3, 3)).toBe("YELLOW");
    expect(wipSemaphore(4, 3)).toBe("RED");
  });

  it("sigue al tope del squad", () => {
    expect(wipSemaphore(2, 2)).toBe("YELLOW");
    expect(wipSemaphore(4, 5)).toBe("GREEN");
  });
});

describe("isFront", () => {
  const t = (over: Partial<FrontCandidate> = {}): FrontCandidate => ({
    status: "IN_PROGRESS",
    ownerId: "ana",
    workKind: null,
    parent: null,
    ...over,
  });

  it("una tarea en curso con responsable es un frente", () => {
    expect(isFront(t())).toBe(true);
  });

  it("revisar también es atención", () => {
    expect(isFront(t({ status: "IN_REVIEW" }))).toBe(true);
  });

  it("lo bloqueado, lo planificado y lo cerrado no son frentes", () => {
    for (const status of ["BLOCKED", "PLANNED", "NOT_STARTED", "COMPLETED"]) {
      expect(isFront(t({ status }))).toBe(false);
    }
  });

  it("sin responsable no es frente de nadie", () => {
    expect(isFront(t({ ownerId: null }))).toBe(false);
  });

  it("el KTLO no es un frente", () => {
    expect(isFront(t({ workKind: "KTLO" }))).toBe(false);
  });

  it("la subtarea dentro de un padre en curso de la misma persona es el mismo frente", () => {
    expect(isFront(t({ parent: { status: "IN_PROGRESS", ownerId: "ana" } }))).toBe(false);
    expect(isFront(t({ parent: { status: "IN_REVIEW", ownerId: "ana" } }))).toBe(false);
  });

  it("si el padre es de otro o no está en curso, la subtarea es un frente propio", () => {
    expect(isFront(t({ parent: { status: "IN_PROGRESS", ownerId: "beto" } }))).toBe(true);
    expect(isFront(t({ parent: { status: "PLANNED", ownerId: "ana" } }))).toBe(true);
  });
});

describe("ktloHours", () => {
  it("el real gana sobre el planificado", () => {
    expect(ktloHours(10, 6)).toEqual({ hours: 6, source: "actual" });
  });

  it("sin real, el planificado y dice que lo es", () => {
    expect(ktloHours(10, null)).toEqual({ hours: 10, source: "planned" });
  });

  it("un real de cero es un dato, no la falta de uno", () => {
    expect(ktloHours(10, 0)).toEqual({ hours: 0, source: "actual" });
  });

  it("sin ninguno, nada", () => {
    expect(ktloHours(null, null)).toBeNull();
  });
});

describe("ktloShare", () => {
  it("proporción del foco", () => {
    expect(ktloShare(12, 60)).toBeCloseTo(0.2);
  });

  it("sin foco no se calcula", () => {
    expect(ktloShare(12, null)).toBeNull();
    expect(ktloShare(12, 0)).toBeNull();
    expect(ktloShare(null, 60)).toBeNull();
  });
});

describe("attentionStatus", () => {
  it("el WIP manda", () => {
    expect(attentionStatus("RED", 0.1)).toBe("RED");
    expect(attentionStatus("YELLOW", 0.1)).toBe("YELLOW");
    expect(attentionStatus("GREEN", 0.1)).toBe("GREEN");
  });

  it("un KTLO por encima del 40 % sube a ámbar aunque el WIP esté verde", () => {
    expect(attentionStatus("GREEN", 0.5)).toBe("YELLOW");
    expect(attentionStatus("GREEN", 0.4)).toBe("GREEN");
  });

  it("sin WIP —sprint futuro— decide el KTLO, y sin él no hay estado", () => {
    expect(attentionStatus(null, 0.5)).toBe("YELLOW");
    expect(attentionStatus(null, 0.2)).toBe("GREEN");
    expect(attentionStatus(null, null)).toBeNull();
  });
});

describe("median", () => {
  it("impar, par y vacío", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
