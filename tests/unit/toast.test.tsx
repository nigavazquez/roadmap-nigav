import { describe, expect, it } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { useState } from "react";
import { ToastProvider, useActionToast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";

/**
 * El aviso de "se guardó".
 *
 * Las dos reglas que tiene son las que lo hacen usable: que no aparezca cuando
 * la acción falló —el error se muestra al lado del campo, que es donde se
 * corrige— y que no se repita en cada render, que es el error clásico de atar
 * un efecto a un objeto de estado.
 */
function Probe() {
  const [state, setState] = useState<ActionState>({ ok: false });
  const [tick, setTick] = useState(0);
  useActionToast(state);
  return (
    <>
      <button onClick={() => setState({ ok: true, message: "Tarea creada." })}>
        guardar
      </button>
      <button onClick={() => setState({ ok: false, message: "Revisá los campos." })}>
        fallar
      </button>
      {/* Re-render sin tocar el estado: es lo que hace `useActionState` en cada
          tecla de un formulario abierto. */}
      <button onClick={() => setTick((n) => n + 1)}>renderizar</button>
      <span data-testid="tick">{tick}</span>
    </>
  );
}

const montar = () =>
  render(
    <ToastProvider>
      <Probe />
    </ToastProvider>
  );

describe("useActionToast", () => {
  it("avisa cuando la acción termina bien", async () => {
    montar();
    await act(async () => screen.getByText("guardar").click());
    expect(screen.getByRole("status").textContent).toContain("Tarea creada.");
  });

  it("no avisa cuando falló: eso va al lado del campo", async () => {
    montar();
    await act(async () => screen.getByText("fallar").click());
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("no se repite si el componente vuelve a renderizar", async () => {
    montar();
    await act(async () => screen.getByText("guardar").click());
    await act(async () => screen.getByText("renderizar").click());
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("se puede cerrar antes de que se vaya solo", async () => {
    montar();
    await act(async () => screen.getByText("guardar").click());
    await act(async () => screen.getByLabelText("Dismiss").click());
    expect(screen.queryByRole("status")).toBeNull();
  });
});
