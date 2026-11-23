import { z } from "zod";

const emptyToUndefined = (v: unknown) =>
  v === "" || v == null ? undefined : v;

export const attachmentFormSchema = z.object({
  url: z.string().url("Enter a valid URL (https://…)").max(2000),
  fileName: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(300).optional()
  ),
});

export type AttachmentFormInput = z.infer<typeof attachmentFormSchema>;

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) obj[key] = value;
  return obj;
}
