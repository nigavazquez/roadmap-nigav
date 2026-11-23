import { describe, expect, it } from "vitest";
import { filterHref, hasActiveFilters, isFilterActive } from "@/lib/filters";

describe("filterHref", () => {
  it("conserva lo que no se tocó", () => {
    // El orden de la tabla no es parte del filtro y filtrar no tiene por qué perderlo.
    const href = filterHref(
      "/tasks",
      { sort: "dueDate", dir: "desc", status: "IN_PROGRESS" },
      { status: "COMPLETED" }
    );
    expect(href).toBe("/tasks?sort=dueDate&dir=desc&status=COMPLETED");
  });

  it("vuelve a la primera página al cambiar un filtro", () => {
    const href = filterHref("/tasks", { page: "4", status: "TODO" }, { status: "DONE" });
    expect(href).toBe("/tasks?status=DONE");
  });

  it("respeta la página cuando el cambio es la paginación misma", () => {
    const href = filterHref("/tasks", { page: "4", status: "TODO" }, { page: "5" });
    expect(href).toBe("/tasks?page=5&status=TODO");
  });

  it("borra el filtro cuando el valor es vacío", () => {
    const href = filterHref("/tasks", { status: "TODO", q: "pago" }, { status: "" });
    expect(href).toBe("/tasks?q=pago");
  });

  it("mantiene el roadmap vacío, que significa 'todos'", () => {
    // Sin esto, elegir "todos los roadmaps" no tiene efecto: al no viajar el
    // parámetro, la sección cae de nuevo en el roadmap en curso del squad.
    const href = filterHref("/kanban", { roadmapId: "rm_1" }, { roadmapId: "" });
    expect(href).toBe("/kanban?roadmapId=");
  });

  it("limpia los filtros dependientes que le indican", () => {
    const href = filterHref(
      "/tasks",
      { roadmapId: "rm_1", projectId: "p_1", phaseId: "f_1" },
      { roadmapId: "rm_2", projectId: undefined, phaseId: undefined }
    );
    expect(href).toBe("/tasks?roadmapId=rm_2");
  });

  it("sin parámetros devuelve la sección pelada", () => {
    expect(filterHref("/risks", { status: "OPEN" }, { status: undefined })).toBe("/risks");
  });
});

describe("isFilterActive", () => {
  it("el vacío del roadmap cuenta como filtro y el de otros no", () => {
    expect(isFilterActive({ roadmapId: "" }, "roadmapId")).toBe(true);
    expect(isFilterActive({ status: "" }, "status")).toBe(false);
    expect(isFilterActive({}, "status")).toBe(false);
    expect(isFilterActive({ status: "TODO" }, "status")).toBe(true);
  });

  it("hasActiveFilters mira sólo los nombres que le pasan", () => {
    expect(hasActiveFilters({ sort: "title" }, ["status", "q"])).toBe(false);
    expect(hasActiveFilters({ sort: "title", q: "a" }, ["status", "q"])).toBe(true);
  });
});
