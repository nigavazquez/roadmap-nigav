/**
 * Parser de un subconjunto de Markdown, suficiente para las descripciones que
 * llegan de Azure DevOps.
 *
 * Medido sobre el tablero real (586 textos): negrita 319, viñetas 234, código
 * inline 83, listas numeradas 12, encabezados 5. Tablas y bloques de código
 * aparecen una vez cada uno.
 *
 * Es puro y sin dependencias: devuelve una estructura de bloques que el
 * componente renderiza con JSX. Nunca produce HTML, así que no hay superficie
 * de inyección — React escapa el texto.
 */

export type Inline =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; value: string; href: string };

/** Un ítem de lista. `checked` es null cuando no es una casilla de tarea. */
export interface ListItem {
  content: Inline[];
  checked: boolean | null;
}

export type Block =
  | { type: "heading"; level: number; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | { type: "list"; ordered: boolean; items: ListItem[] }
  | { type: "code"; value: string };

/** Sólo se enlaza lo que es navegable; nada de javascript: ni data:. */
function safeHref(href: string): string | null {
  return /^https?:\/\//i.test(href.trim()) ? href.trim() : null;
}

/**
 * Divide una línea en fragmentos. El orden importa: el código inline se
 * reconoce primero para que un `**` dentro de backticks no se lea como negrita.
 */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) {
      out.push({ type: "text", value: text.slice(last, m.index) });
    }
    if (m[1] !== undefined) {
      out.push({ type: "code", value: m[1] });
    } else if (m[2] !== undefined) {
      out.push({ type: "bold", value: m[2] });
    } else if (m[3] !== undefined && m[4] !== undefined) {
      const href = safeHref(m[4]);
      out.push(
        href
          ? { type: "link", value: m[3], href }
          : { type: "text", value: m[0] }
      );
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out.length > 0 ? out : [{ type: "text", value: text }];
}

const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s*[-*]\s+(.*)$/;
/** Casilla de tarea de Markdown: `- [ ] hacer algo` / `- [x] hecho`. */
const CHECKBOX = /^\[([ xX])\]\s+(.*)$/;
const ORDERED = /^\s*\d+\.\s+(.*)$/;
const FENCE = /^\s*```/;

/** Agrupa las líneas en bloques: encabezados, listas, código y párrafos. */
export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ type: "paragraph", content: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (FENCE.test(line)) {
      flushParagraph();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: "code", value: body.join("\n") });
      continue;
    }

    if (line.trim() === "") {
      flushParagraph();
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({
        type: "heading",
        level: heading[1].length,
        content: parseInline(heading[2]),
      });
      continue;
    }

    const bullet = BULLET.exec(line);
    const ordered = bullet ? null : ORDERED.exec(line);
    if (bullet || ordered) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      const items: ListItem[] = [];
      // Consume todas las líneas seguidas del mismo tipo de lista.
      while (i < lines.length) {
        const b = BULLET.exec(lines[i]);
        const o = ORDERED.exec(lines[i]);
        const match = isOrdered ? o : b;
        if (!match || (isOrdered ? Boolean(b) && !o : Boolean(o) && !b)) break;
        const box = CHECKBOX.exec(match[1]);
        items.push(
          box
            ? { content: parseInline(box[2]), checked: box[1].toLowerCase() === "x" }
            : { content: parseInline(match[1]), checked: null }
        );
        i += 1;
      }
      i -= 1;
      blocks.push({ type: "list", ordered: isOrdered, items });
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  return blocks;
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

/** Ítem de una checklist, con la línea del texto original a la que pertenece. */
export interface ChecklistItem {
  index: number;
  text: string;
  checked: boolean;
}

/**
 * Lee un texto como checklist: cada ítem de lista es un criterio.
 *
 * Una viñeta común (`- hacer algo`) cuenta como criterio **sin cumplir**: los
 * criterios de aceptación del tablero están escritos así, y esperar a que
 * alguien los reescriba con `- [ ]` sería no mostrar nada.
 */
export function parseChecklist(text: string): ChecklistItem[] {
  const out: ChecklistItem[] = [];
  let index = 0;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const match = BULLET.exec(line) ?? ORDERED.exec(line);
    if (!match) continue;
    const box = CHECKBOX.exec(match[1]);
    out.push({
      index,
      text: box ? box[2] : match[1],
      checked: box ? box[1].toLowerCase() === "x" : false,
    });
    index += 1;
  }
  return out;
}

/**
 * Marca o desmarca el ítem `index` y devuelve el texto completo actualizado.
 *
 * Se guarda en el mismo campo de texto usando la sintaxis estándar de Markdown,
 * así que no hace falta una tabla aparte y el texto se sigue pudiendo editar a
 * mano en el formulario. Una viñeta común se convierte a casilla al tildarla.
 */
export function toggleChecklistItem(
  text: string,
  index: number,
  checked: boolean
): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let seen = 0;
  return lines
    .map((line) => {
      const match = BULLET.exec(line) ?? ORDERED.exec(line);
      if (!match) return line;
      const current = seen;
      seen += 1;
      if (current !== index) return line;

      const box = CHECKBOX.exec(match[1]);
      const body = box ? box[2] : match[1];
      // Se conserva la sangría y el marcador original (`-`, `*` o `1.`).
      const marker = line.slice(0, line.length - match[1].length);
      return `${marker}[${checked ? "x" : " "}] ${body}`;
    })
    .join("\n");
}
