import { z } from "zod";

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;

export const commentFormSchema = z.object({
  content: z.string().trim().min(1, "Write a comment").max(5000),
  parentId: z.preprocess(emptyToUndefined, z.string().cuid().optional()),
});

export type CommentFormInput = z.infer<typeof commentFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}

/**
 * Detecta menciones (@nombre / @usuario) en el texto y las mapea a IDs de usuario
 * conocidos (miembros del proyecto). Coincide por primer nombre o por la parte
 * local del email.
 */
export function parseMentions(
  content: string,
  users: { id: string; name: string | null; email: string }[]
): string[] {
  const tokens = new Set(
    (content.match(/@([\p{L}0-9._-]+)/gu) ?? []).map((t) =>
      t.slice(1).toLowerCase()
    )
  );
  if (tokens.size === 0) return [];

  const matched = new Set<string>();
  for (const u of users) {
    const first = (u.name ?? "").trim().split(/\s+/)[0]?.toLowerCase();
    const local = u.email.split("@")[0]?.toLowerCase();
    if ((first && tokens.has(first)) || (local && tokens.has(local))) {
      matched.add(u.id);
    }
  }
  return [...matched];
}
