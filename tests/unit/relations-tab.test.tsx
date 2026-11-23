// `@testing-library/jest-dom` está en las dependencias de desarrollo pero la
// configuración de vitest no lo carga: se importa acá, que es donde se usa.
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RelationsTab } from "@/components/tasks/task-collab-tabs";
import { MAX_SUBTASKS } from "@/config/tasks";

/**
 * El alta de subtarea desde el panel.
 *
 * Lo que se prueba acá no es que cree —eso lo hace `createTask`, con sus
 * reglas y sus pruebas— sino **cuándo se ofrece**. La regla del árbol vive en el
 * dominio y va a rechazar el alta igual; el punto es que la interfaz no ofrezca
 * lo que va a fallar, que es el mismo criterio que ya usa el menú del árbol del
 * proyecto.
 */

const subtareas = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    title: `Subtarea ${i}`,
    status: "NOT_STARTED",
  }));

const noop = async () => ({ ok: true });

describe("RelationsTab", () => {
  it("ofrece el alta en una tarea raíz con permiso", () => {
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={[]}
        canEdit
        onCreateSubtask={noop}
      />
    );
    expect(
      screen.getByLabelText("Subtask title")
    ).toBeInTheDocument();
  });

  it("no la ofrece sobre una subtarea: es el último nivel", () => {
    render(
      <RelationsTab
        parentId="padre"
        parentTitle="La tarea padre"
        subtasks={[]}
        canEdit
        onCreateSubtask={noop}
      />
    );
    expect(screen.queryByLabelText("Subtask title")).toBeNull();
    // Igual muestra de qué cuelga: la solapa no se queda vacía.
    expect(screen.getByText("La tarea padre")).toBeInTheDocument();
  });

  it("no la ofrece al llegar al tope, y dice por qué", () => {
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={subtareas(MAX_SUBTASKS)}
        canEdit
        onCreateSubtask={noop}
      />
    );
    expect(screen.queryByLabelText("Subtask title")).toBeNull();
    expect(
      screen.getByText(new RegExp(`maximum of ${MAX_SUBTASKS} subtasks`))
    ).toBeInTheDocument();
  });

  it("no la ofrece sin permiso de escritura", () => {
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={subtareas(2)}
        canEdit={false}
        onCreateSubtask={noop}
      />
    );
    expect(screen.queryByLabelText("Subtask title")).toBeNull();
    expect(screen.getByText("Subtarea 0")).toBeInTheDocument();
  });

  it("crea con el título recortado y limpia el campo", async () => {
    const onCreateSubtask = vi.fn(async () => ({ ok: true }));
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={[]}
        canEdit
        onCreateSubtask={onCreateSubtask}
      />
    );
    const campo = screen.getByLabelText("Subtask title");
    await userEvent.type(campo, "  Fijar la regla  ");
    await userEvent.click(screen.getByRole("button", { name: /Add/ }));

    await waitFor(() =>
      expect(onCreateSubtask).toHaveBeenCalledWith("Fijar la regla")
    );
    await waitFor(() => expect(campo).toHaveValue(""));
  });

  it("Enter alcanza: no hay que ir al botón", async () => {
    const onCreateSubtask = vi.fn(async () => ({ ok: true }));
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={[]}
        canEdit
        onCreateSubtask={onCreateSubtask}
      />
    );
    await userEvent.type(
      screen.getByLabelText("Subtask title"),
      "Con teclado{Enter}"
    );
    await waitFor(() =>
      expect(onCreateSubtask).toHaveBeenCalledWith("Con teclado")
    );
  });

  it("un título vacío no manda nada", async () => {
    const onCreateSubtask = vi.fn(async () => ({ ok: true }));
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={[]}
        canEdit
        onCreateSubtask={onCreateSubtask}
      />
    );
    await userEvent.type(
      screen.getByLabelText("Subtask title"),
      "   {Enter}"
    );
    expect(onCreateSubtask).not.toHaveBeenCalled();
  });

  it("el error del servidor queda a la vista y el título no se pierde", async () => {
    const onCreateSubtask = vi.fn(async () => ({
      ok: false,
      message: "A task allows at most 8 subtasks.",
    }));
    render(
      <RelationsTab
        parentId={null}
        parentTitle={null}
        subtasks={[]}
        canEdit
        onCreateSubtask={onCreateSubtask}
      />
    );
    const campo = screen.getByLabelText("Subtask title");
    await userEvent.type(campo, "La que no entra{Enter}");

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/at most 8 subtasks/)
    );
    expect(campo).toHaveValue("La que no entra");
  });
});
