import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagChips, TaskTags } from "@/components/tasks/task-tags";
import { MAX_TASK_TAGS } from "@/config/tasks";

/**
 * El control de etiquetas.
 *
 * La normalización la garantiza el dominio —el índice único del catálogo—, así
 * que acá se prueba lo que sólo puede fallar en la interfaz: que se mande el
 * juego completo, que elegir algo ya puesto no dispare un guardado que no
 * cambia nada, y que el tope no se pase por un campo de texto.
 */

const catalogo = [
  { value: "deuda-tecnica", label: "Deuda Técnica" },
  { value: "seguridad", label: "seguridad" },
];

describe("TaskTags", () => {
  it("sin permiso muestra las etiquetas y no ofrece editarlas", () => {
    render(
      <TaskTags
        tags={[{ name: "seguridad", slug: "seguridad" }]}
        catalog={catalogo}
        canEdit={false}
        onSave={async () => ({ ok: true })}
      />
    );
    expect(screen.getByText("seguridad")).toBeInTheDocument();
    expect(screen.queryByLabelText("Add tag")).toBeNull();
  });

  it("sin permiso y sin etiquetas lo dice, en vez de dejar el hueco", () => {
    render(
      <TaskTags
        tags={[]}
        catalog={catalogo}
        canEdit={false}
        onSave={async () => ({ ok: true })}
      />
    );
    expect(screen.getByText("No tags.")).toBeInTheDocument();
  });

  it("agrega mandando el juego completo, no sólo la nueva", async () => {
    const onSave = vi.fn(async () => ({ ok: true }));
    render(
      <TaskTags
        tags={[{ name: "seguridad", slug: "seguridad" }]}
        catalog={catalogo}
        canEdit
        onSave={onSave}
      />
    );
    await userEvent.type(
      screen.getByLabelText("Add tag"),
      "plataforma{Enter}"
    );
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(["seguridad", "plataforma"])
    );
  });

  it("quitar manda el juego sin esa etiqueta", async () => {
    const onSave = vi.fn(async () => ({ ok: true }));
    render(
      <TaskTags
        tags={[
          { name: "seguridad", slug: "seguridad" },
          { name: "Deuda Técnica", slug: "deuda-tecnica" },
        ]}
        catalog={catalogo}
        canEdit
        onSave={onSave}
      />
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Remove tag seguridad" })
    );
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(["Deuda Técnica"]));
  });

  it("una etiqueta ya puesta no dispara un guardado, aunque venga con otra grafía", async () => {
    const onSave = vi.fn(async () => ({ ok: true }));
    render(
      <TaskTags
        tags={[{ name: "Deuda Técnica", slug: "deuda-tecnica" }]}
        catalog={catalogo}
        canEdit
        onSave={onSave}
      />
    );
    const campo = screen.getByLabelText("Add tag");
    await userEvent.type(campo, "deuda tecnica{Enter}");
    expect(onSave).not.toHaveBeenCalled();
    // Se limpia igual: quien la eligió del autocompletado ya la tiene puesta.
    expect(campo).toHaveValue("");
  });

  it("no ofrece lo que ya está puesto", () => {
    render(
      <TaskTags
        tags={[{ name: "seguridad", slug: "seguridad" }]}
        catalog={catalogo}
        canEdit
        onSave={async () => ({ ok: true })}
      />
    );
    const opciones = Array.from(
      document.querySelectorAll("datalist option")
    ).map((o) => o.getAttribute("value"));
    expect(opciones).toEqual(["Deuda Técnica"]);
  });

  it("en el tope no deja escribir y dice el máximo", () => {
    const llenas = Array.from({ length: MAX_TASK_TAGS }, (_, i) => ({
      name: `t${i}`,
      slug: `t${i}`,
    }));
    render(
      <TaskTags
        tags={llenas}
        catalog={catalogo}
        canEdit
        onSave={async () => ({ ok: true })}
      />
    );
    const campo = screen.getByLabelText("Add tag");
    expect(campo).toBeDisabled();
    expect(campo).toHaveAttribute("placeholder", `Max ${MAX_TASK_TAGS}`);
  });

  it("el error del servidor queda a la vista", async () => {
    render(
      <TaskTags
        tags={[]}
        catalog={catalogo}
        canEdit
        onSave={async () => ({ ok: false, message: "No se pudo guardar." })}
      />
    );
    await userEvent.type(
      screen.getByLabelText("Add tag"),
      "algo{Enter}"
    );
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("No se pudo guardar.")
    );
  });
});

describe("TagChips", () => {
  it("sin etiquetas no dibuja nada", () => {
    const { container } = render(<TagChips tags={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("cuenta las que no entran en vez de recortarlas en silencio", () => {
    const tags = Array.from({ length: 7 }, (_, i) => ({
      name: `t${i}`,
      slug: `t${i}`,
    }));
    render(<TagChips tags={tags} max={3} />);
    expect(screen.getByText("t0")).toBeInTheDocument();
    expect(screen.queryByText("t3")).toBeNull();
    expect(screen.getByText("+4")).toBeInTheDocument();
  });

  it("el resto se puede leer al pasar por encima", () => {
    const tags = Array.from({ length: 5 }, (_, i) => ({
      name: `t${i}`,
      slug: `t${i}`,
    }));
    render(<TagChips tags={tags} max={2} />);
    expect(screen.getByText("+3")).toHaveAttribute("title", "t2, t3, t4");
  });
});
