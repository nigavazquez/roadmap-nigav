import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/modules/google-chat/actions", () => ({
  saveChatSpacesAction: vi.fn(),
  disconnectChatAction: vi.fn(),
}));

import { GoogleChatSettings } from "@/components/settings/google-chat";

/**
 * El botón de seleccionar o deseleccionar todo.
 *
 * Lo que oculta el filtro sigue viajando en el formulario, así que el riesgo
 * es silencioso: deseleccionar con una búsqueda activa no puede quitar
 * permisos de lectura sobre espacios que la persona no está viendo.
 */

const espacios = [
  { name: "spaces/a", displayName: "Proyecto Roadmap IT", spaceType: "SPACE" },
  { name: "spaces/b", displayName: "Proyecto Atlas", spaceType: "SPACE" },
  { name: "spaces/c", displayName: "Almuerzo", spaceType: "SPACE" },
];

function renderSelector(chosen: string[] = []) {
  render(
    <GoogleChatSettings status="connected" lastUsedAt={null} available={espacios} chosen={chosen} />
  );
}

const casilla = (nombre: string) => screen.getByRole("checkbox", { name: new RegExp(nombre) });

describe("GoogleChatSettings, seleccionar todo", () => {
  it("sin filtro marca todo y la segunda vez lo desmarca", async () => {
    renderSelector();
    await userEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.getByText(/3 selected/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Deselect all" }));
    expect(screen.getByText(/0 selected/)).toBeInTheDocument();
  });

  it("con filtro solo toca lo que coincide", async () => {
    renderSelector(["spaces/c"]);
    await userEvent.type(screen.getByRole("searchbox"), "proyecto");
    await userEvent.click(screen.getByRole("button", { name: "Select shown" }));
    expect(casilla("Proyecto Roadmap IT")).toBeChecked();
    expect(casilla("Proyecto Atlas")).toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: "Deselect shown" }));
    expect(casilla("Proyecto Roadmap IT")).not.toBeChecked();
    // Almuerzo está oculto por el filtro y sigue elegido.
    expect(screen.getByText(/1 selected/)).toBeInTheDocument();
  });

  it("no cuenta lo elegido que Google ya no devuelve", () => {
    renderSelector(["spaces/a", "spaces/gone"]);
    expect(screen.getByText(/1 selected/)).toBeInTheDocument();
  });
});
