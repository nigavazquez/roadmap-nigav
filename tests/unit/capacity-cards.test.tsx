// jest-dom no está en el setup global de vitest: se importa donde se usa.
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/modules/capacity/actions", () => ({ setCapacityAction: vi.fn() }));

import { HoursSprintCard } from "@/components/capacity/hours-sprint-card";
import { AttentionSprintCard } from "@/components/capacity/attention-sprint-card";
import { AttentionGuide } from "@/components/capacity/attention-guide";
import type { SprintLoad } from "@/modules/capacity/queries";
import type { SprintAttention } from "@/modules/capacity/attention";

afterEach(() => cleanup());

const hoursSprint: SprintLoad = {
  id: "s1",
  name: "Sprint 20 · 2026",
  startDate: new Date("2026-09-28T03:00:00Z"),
  endDate: new Date("2026-10-11T03:00:00Z"),
  isCurrent: true,
  totalAvailable: 100,
  totalDemand: 92,
  taskCount: 4,
  estimatedCount: 3,
  unassignedHours: 0,
  people: [
    {
      userId: "u1", name: "Ana", email: "ana@example.com", image: null,
      availableHours: 100, demandHours: 92, taskCount: 4, estimatedCount: 3,
      semaphore: "YELLOW", ratio: 0.92,
    },
  ],
};

describe("tarjeta por horas", () => {
  it("es la de siempre: demanda contra capacidad, sin métricas de atención", () => {
    render(<HoursSprintCard sprint={hoursSprint} canManage people={[]} />);
    expect(screen.getByText("Demand / Capacity")).toBeInTheDocument();
    for (const h of ["Person", "Assigned", "Available", "Load", "Status"]) {
      expect(screen.getByRole("columnheader", { name: h })).toBeInTheDocument();
    }
    expect(screen.getByText(/have no\s+hours entered/)).toBeInTheDocument();
    expect(screen.getByText("3/4 estimated")).toBeInTheDocument();
    expect(screen.getByText("In this sprint, excluding meetings and support.")).toBeInTheDocument();
    expect(screen.queryByText(/WIP/)).not.toBeInTheDocument();
    expect(screen.queryByText(/KTLO/)).not.toBeInTheDocument();
  });
});

const attentionSprint: SprintAttention = {
  id: "s1",
  name: "Sprint 20 · 2026",
  startDate: new Date("2026-09-28T03:00:00Z"),
  endDate: new Date("2026-10-11T03:00:00Z"),
  isCurrent: true,
  wipLimit: 3,
  wip: 4,
  sizes: { S: 1, M: 1, L: 1 },
  unsized: 2,
  largeUndivided: 1,
  ktloTasks: 1,
  inactiveOwnerFronts: 2,
  ktlo: { hours: 30, source: "planned", ratio: 0.5 },
  focusHours: 60,
  closed: { count: 2, medianDays: { S: 1, M: null, L: null }, withoutStart: 1 },
  people: [
    {
      userId: "u1", name: "Ana", email: "ana@example.com",
      wip: 4, wipSemaphore: "RED", sizes: { S: 1, M: 1, L: 1 }, unsized: 2,
      focusHours: 60, ktlo: { hours: 30, source: "planned", ratio: 0.5 },
      ktloPlannedHours: 30, ktloActualHours: null, status: "RED",
    },
    {
      userId: "u2", name: "Beto", email: "beto@example.com",
      wip: 0, wipSemaphore: "GREEN", sizes: { S: 0, M: 0, L: 0 }, unsized: 0,
      focusHours: null, ktlo: null, ktloPlannedHours: null, ktloActualHours: null,
      status: "GREEN",
    },
  ],
};

describe("tarjeta por atención", () => {
  it("muestra WIP, tamaños, KTLO y foco por persona", () => {
    render(<AttentionSprintCard sprint={attentionSprint} canManage people={[]} />);
    for (const h of ["Person", "WIP", "Tasks S/M/L", "KTLO (h)", "Focus available (h)", "Status"]) {
      expect(screen.getByRole("columnheader", { name: h })).toBeInTheDocument();
    }
    expect(screen.queryByText("Demand / Capacity")).not.toBeInTheDocument();
    expect(screen.getByText("2 tasks have no size · 1 L task not split.")).toBeInTheDocument();
  });

  it("el estado habla de un tope, no de una meta", () => {
    render(<AttentionSprintCard sprint={attentionSprint} canManage={false} people={[]} />);
    expect(screen.getByText("Over limit")).toBeInTheDocument();
    expect(screen.getByText("OK")).toBeInTheDocument();
    expect(screen.queryByText("Missed")).not.toBeInTheDocument();
  });

  it("avisa los frentes de personas dadas de baja", () => {
    render(<AttentionSprintCard sprint={attentionSprint} canManage={false} people={[]} />);
    expect(screen.getByText(/2 tasks are in progress under people\s+who are no longer active/)).toBeInTheDocument();
  });

  it("sin foco cargado muestra un guion y no calcula porcentaje", () => {
    render(<AttentionSprintCard sprint={attentionSprint} canManage={false} people={[]} />);
    const beto = screen.getByText("Beto").closest("tr");
    expect(beto?.textContent).toContain("—");
    expect(beto?.textContent).not.toContain("%");
  });

  it("el formulario habla de foco y suma el KTLO", () => {
    render(<AttentionSprintCard sprint={attentionSprint} canManage people={[]} />);
    expect(screen.getByLabelText(/Focus hours/)).toBeInTheDocument();
    expect(screen.getByLabelText(/KTLO planned/)).toBeInTheDocument();
    expect(screen.getByText(/Support is not subtracted here/)).toBeInTheDocument();
  });
});

describe("cuadro explicativo", () => {
  it("se colapsa y lo recuerda", async () => {
    // El `localStorage` de este entorno no es confiable: uno en memoria alcanza.
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
    const user = userEvent.setup();
    render(<AttentionGuide />);
    expect(screen.getByText(/human attention/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /How to read this page/ }));
    expect(screen.queryByText(/human attention/)).not.toBeInTheDocument();

    cleanup();
    render(<AttentionGuide />);
    expect(screen.queryByText(/human attention/)).not.toBeInTheDocument();
    expect(store.get("capacity:attention-guide:collapsed")).toBe("1");
    vi.unstubAllGlobals();
  });
});
