"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Check, X } from "lucide-react";
import type { ActionState } from "@/lib/action-state";

/**
 * Avisos de que algo pasó.
 *
 * La aplicación no tenía ninguno: guardabas, el diálogo se cerraba y la
 * pantalla quedaba igual que antes hasta que el servidor devolvía los datos
 * nuevos. En una app de escritorio eso se lee como "no hizo nada", y la
 * reacción es volver a apretar.
 *
 * Sólo avisan del **éxito**. Los errores ya se muestran donde están los campos,
 * que es donde hay que corregirlos; sacarlos de ahí y ponerlos en una esquina
 * que se va sola sería peor. Un aviso que no se puede accionar tiene que ser
 * corto y desaparecer; uno que sí, se queda al lado del campo.
 */

type Toast = { id: number; message: string };

const ToastContext = createContext<((message: string) => void) | null>(null);

/** Cuánto queda a la vista. Alcanza para leer una frase sin quedar estorbando. */
const DURATION_MS = 4000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message: string) => {
    const id = nextId.current++;
    setToasts((prev) => [...prev, { id, message }]);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/*
        `polite` y no `assertive`: confirmar algo que la persona acaba de hacer
        no justifica interrumpir lo que esté leyendo un lector de pantalla.
      */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const id = setTimeout(() => onDismiss(toast.id), DURATION_MS);
    return () => clearTimeout(id);
  }, [toast.id, onDismiss]);

  return (
    <div
      role="status"
      className="toast-in pointer-events-auto flex items-start gap-2 rounded-md border border-[var(--tone-success-bd)] bg-[var(--tone-success-bg)] px-3 py-2.5 text-sm text-[var(--tone-success-fg)] shadow-lg"
    >
      <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">{toast.message}</p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss"
        className="-mr-1 -mt-0.5 rounded p-1 opacity-70 transition-opacity hover:opacity-100"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}

/**
 * Avisa cuando una acción de servidor terminó bien.
 *
 * Se pasa el estado de `useActionState` tal cual. Sólo dispara en la
 * transición: sin la comparación contra el estado anterior, cada render del
 * componente volvería a mostrar el mismo aviso.
 */
export function useActionToast(state: ActionState) {
  const toast = useContext(ToastContext);
  const previo = useRef(state);

  useEffect(() => {
    if (state === previo.current) return;
    previo.current = state;
    if (state.ok && state.message) toast?.(state.message);
  }, [state, toast]);
}

/**
 * Corre `fn` **una vez** cuando una acción de servidor terminó bien.
 *
 * Misma idea que `useActionToast` y por la misma razón: `useActionState`
 * devuelve un objeto nuevo por corrida, así que su identidad alcanza para
 * disparar en la transición y no en cada render.
 *
 * Acá importa todavía más, porque lo que se corre suele cambiar estado. El
 * caso que lo motivó: el panel de tarea recarga su detalle al publicarse un
 * comentario, eso provoca un render, y si el efecto dependiera de la identidad
 * de la función —que es nueva en cada render— la recarga se volvería a
 * disparar sola. `fn` se lee de una ref por eso: quien la pasa no tiene que
 * acordarse de memorizarla.
 */
export function useOnActionSuccess(state: ActionState, fn: () => void) {
  const previo = useRef<ActionState | null>(null);
  const ultima = useRef(fn);

  // En un efecto y no durante el render: escribir una ref mientras se renderiza
  // no está permitido. Los efectos corren en orden de declaración, así que para
  // cuando el de abajo dispara, esto ya guardó la versión de este render.
  useEffect(() => {
    ultima.current = fn;
  });

  useEffect(() => {
    if (!state.ok || previo.current === state) return;
    previo.current = state;
    ultima.current();
  }, [state]);
}

/** Para avisar por fuera de una acción de formulario. */
export function useToast() {
  const toast = useContext(ToastContext);
  return toast ?? (() => {});
}
