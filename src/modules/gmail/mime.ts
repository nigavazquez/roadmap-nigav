/**
 * Armado de un borrador como mensaje RFC 2822, en texto plano UTF-8.
 *
 * A mano y no con una librería: son unos pocos encabezados, y así queda a la
 * vista qué se manda a Gmail. Funciones puras, sin red.
 */

export interface DraftParts {
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  /** `Message-ID` del mensaje respondido. Con esto Gmail lo pone en el hilo. */
  inReplyTo?: string;
  /** Cadena `References` del mensaje respondido, sin el `Message-ID` final. */
  references?: string;
}

/** Tope de destinatarios por borrador, entre `to` y `cc`. */
export const MAX_RECIPIENTS = 20;

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export function isEmail(s: string): boolean {
  return EMAIL_RE.test(s);
}

/**
 * Las direcciones de un encabezado como `"Pérez, Ana" <ana@x.com>, bo@y.com`.
 *
 * Sólo la dirección de cada entrada —lo que va entre `<>` o, sin ángulos, la
 * entrada entera—, nunca lo que aparezca en el nombre visible: un tercero
 * podría poner `"jefe@example.com" <x@evil.com>` y sumar destinatarios que nadie
 * eligió.
 */
export function addressesIn(header: string | undefined): string[] {
  if (!header) return [];
  // Separar por comas o punto y coma fuera de comillas.
  const entries: string[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of header) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === "," || ch === ";")) {
      entries.push(cur);
      cur = "";
    } else cur += ch;
  }
  entries.push(cur);
  const out: string[] = [];
  for (const e of entries) {
    const angled = e.replace(/"[^"]*"/g, "").match(/<([^<>]+)>/);
    const addr = (angled ? angled[1] : e).trim().toLowerCase();
    if (isEmail(addr)) out.push(addr);
  }
  return [...new Set(out)];
}

/**
 * Los identificadores de mensaje de un `Message-ID` o `References` ajeno, y
 * nada más. Vienen de un tercero y se copian al borrador: así no pueden
 * arrastrar un salto de línea ni otro encabezado.
 */
export function messageIds(header: string | undefined): string {
  return (header?.match(/<[^<>\s]+>/g) ?? []).join(" ");
}

/** Un encabezado con caracteres fuera de ASCII va codificado; si no, tal cual. */
export function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, " ");
  if (/^[\x00-\x7F]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

/** El asunto de una respuesta: con «Re:» una sola vez. */
export function replySubject(subject: string): string {
  return /^\s*re:/i.test(subject) ? subject.trim() : `Re: ${subject.trim()}`;
}

/** El mensaje completo, en base64url, que es lo que espera `message.raw`. */
export function buildRaw(parts: DraftParts): string {
  const lines = [
    `To: ${parts.to.join(", ")}`,
    ...(parts.cc?.length ? [`Cc: ${parts.cc.join(", ")}`] : []),
    `Subject: ${encodeHeader(parts.subject)}`,
    ...(messageIds(parts.inReplyTo)
      ? [
          `In-Reply-To: ${messageIds(parts.inReplyTo)}`,
          `References: ${[messageIds(parts.references), messageIds(parts.inReplyTo)].filter(Boolean).join(" ")}`,
        ]
      : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(parts.body, "utf8").toString("base64"),
  ];
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}
