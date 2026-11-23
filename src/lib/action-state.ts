/** Estado estándar devuelto por las server actions (para useActionState). */
export type ActionState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string[] | undefined>;
};

export const initialActionState: ActionState = { ok: false };
