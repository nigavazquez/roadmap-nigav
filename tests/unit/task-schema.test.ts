import { describe, expect, it } from "vitest";
import { taskFormSchema } from "@/modules/tasks/schema";

/** Un cuid válido cualquiera, para los campos que lo exigen. */
const CUID = "clh0000000000000000000000";

const base = {
  projectId: "p1",
  // La fase es obligatoria en tareas de primer nivel; estas pruebas son sobre
  // otras reglas, así que la traen resuelta.
  phaseId: CUID,
  title: "Tarea",
  status: "NOT_STARTED",
  priority: "MEDIUM",
  progress: "0",
};

describe("taskFormSchema · regla de tarea crítica", () => {
  it("acepta una tarea media sin responsable ni fecha", () => {
    expect(taskFormSchema.safeParse(base).success).toBe(true);
  });

  it("rechaza una tarea crítica sin responsable ni fecha límite", () => {
    const r = taskFormSchema.safeParse({ ...base, priority: "CRITICAL" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const fields = r.error.issues.map((i) => i.path[0]);
      expect(fields).toContain("ownerId");
      expect(fields).toContain("dueDate");
    }
  });

  it("acepta una tarea crítica con responsable y fecha", () => {
    const r = taskFormSchema.safeParse({
      ...base,
      priority: "CRITICAL",
      ownerId: "clz0000000000000000000000",
      dueDate: "2026-09-30",
    });
    expect(r.success).toBe(true);
  });
});

describe("la fase es obligatoria en tareas de primer nivel", () => {
  const sinFase = { ...base, phaseId: undefined };

  it("rechaza una tarea raíz sin fase", () => {
    const r = taskFormSchema.safeParse(sinFase);
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.flatten().fieldErrors.phaseId?.[0]).toMatch(/Pick a phase/);
    }
  });

  it("acepta una tarea raíz con fase", () => {
    expect(taskFormSchema.safeParse(base).success).toBe(true);
  });

  it("no le exige fase a una subtarea: hereda la del padre", () => {
    const r = taskFormSchema.safeParse({ ...sinFase, parentId: CUID });
    expect(r.success).toBe(true);
  });
});

describe("taskFormSchema · sprint", () => {
  it("deja pasar el sprint elegido a mano", () => {
    const r = taskFormSchema.safeParse({ ...base, sprintId: CUID });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.sprintId).toBe(CUID);
  });

  it("el select vacío llega como automático, no como sprint vacío", () => {
    // Es la diferencia entre "que lo decidan las fechas" y "sin sprint": el
    // formulario manda "" y el dominio tiene que leerlo como automático.
    const r = taskFormSchema.safeParse({ ...base, sprintId: "" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.sprintId).toBeUndefined();
  });

  it("sin el campo tampoco falla: es opcional", () => {
    const r = taskFormSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.sprintId).toBeUndefined();
  });

  it("rechaza un id que no es un cuid", () => {
    const r = taskFormSchema.safeParse({ ...base, sprintId: "sprint-17" });
    expect(r.success).toBe(false);
  });
});
