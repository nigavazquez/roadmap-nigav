import { describe, expect, it, vi } from "vitest";
import { render, act } from "@testing-library/react";
import { useState } from "react";
import { useOnActionSuccess } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";

/**
 * Correr algo cuando una acción de servidor terminó bien.
 *
 * Las dos reglas que tiene son las que lo hacen seguro, y la segunda no es
 * teórica: lo que se corre acá suele recargar datos, o sea provocar un render.
 * Si el efecto se volviera a disparar por eso, no habría forma de salir.
 */
function Sujeto({
  state,
  fn,
}: {
  state: ActionState;
  fn: () => void;
}) {
  const [, setTick] = useState(0);
  useOnActionSuccess(state, fn);
  return (
    <button type="button" onClick={() => setTick((t) => t + 1)}>
      re-render
    </button>
  );
}

const ok = (): ActionState => ({ ok: true });

describe("useOnActionSuccess", () => {
  it("no corre nada si la acción falló", () => {
    const fn = vi.fn();
    render(<Sujeto state={{ ok: false, message: "no" }} fn={fn} />);
    expect(fn).not.toHaveBeenCalled();
  });

  it("corre una vez cuando la acción sale bien", () => {
    const fn = vi.fn();
    const { rerender } = render(<Sujeto state={{ ok: false }} fn={fn} />);
    rerender(<Sujeto state={ok()} fn={fn} />);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("no se repite en cada render, aunque el estado siga en ok", () => {
    /*
      El error clásico. Acá cuesta caro: quien lo usa recarga el detalle del
      panel, eso re-renderiza, y un efecto que se dispare de nuevo entraría en
      un bucle sin salida.
    */
    const fn = vi.fn();
    const estado = ok();
    const { rerender, getByRole } = render(<Sujeto state={estado} fn={fn} />);
    expect(fn).toHaveBeenCalledTimes(1);

    // Re-render con el MISMO estado, tres veces y por dos caminos distintos.
    rerender(<Sujeto state={estado} fn={fn} />);
    rerender(<Sujeto state={estado} fn={fn} />);
    act(() => getByRole("button").click());
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("no depende de que quien la pasa memorice la función", () => {
    /*
      La función llega nueva en cada render —es lo normal cuando se escribe
      inline—, y aun así no vuelve a dispararse. Sin esto, memorizar dejaría de
      ser una optimización y pasaría a ser un requisito para no romper.
    */
    const corridas: number[] = [];
    const estado = ok();
    const { rerender } = render(
      <Sujeto state={estado} fn={() => corridas.push(1)} />
    );
    rerender(<Sujeto state={estado} fn={() => corridas.push(2)} />);
    rerender(<Sujeto state={estado} fn={() => corridas.push(3)} />);
    expect(corridas).toEqual([1]);
  });

  it("una acción nueva vuelve a dispararlo", () => {
    // Comentar dos veces seguidas tiene que recargar dos veces.
    const fn = vi.fn();
    const { rerender } = render(<Sujeto state={ok()} fn={fn} />);
    rerender(<Sujeto state={ok()} fn={fn} />);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
