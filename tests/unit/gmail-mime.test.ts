import { describe, expect, it } from "vitest";
import {
  addressesIn,
  buildRaw,
  encodeHeader,
  isEmail,
  messageIds,
  replySubject,
} from "@/modules/gmail/mime";

const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");

describe("borrador en MIME", () => {
  it("encabezados y cuerpo en UTF-8", () => {
    const text = decode(
      buildRaw({ to: ["a@x.com"], cc: ["b@y.com"], subject: "Muestra aprobada ✓", body: "Gracias, señores." })
    );
    expect(text).toContain("To: a@x.com\r\nCc: b@y.com\r\n");
    expect(text).toContain(`Subject: ${encodeHeader("Muestra aprobada ✓")}`);
    expect(text).toContain('Content-Type: text/plain; charset="UTF-8"');
    const body = text.split("\r\n\r\n")[1];
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Gracias, señores.");
  });

  it("una respuesta lleva In-Reply-To y la cadena References", () => {
    const text = decode(
      buildRaw({
        to: ["a@x.com"],
        subject: "Re: Molde",
        body: "ok",
        inReplyTo: "<m2@x>",
        references: "<m1@x>",
      })
    );
    expect(text).toContain("In-Reply-To: <m2@x>\r\nReferences: <m1@x> <m2@x>\r\n");
  });

  it("un encabezado no puede inyectar otro", () => {
    expect(encodeHeader("Hola\r\nBcc: x@y.com")).toBe("Hola Bcc: x@y.com");
  });
});

describe("ayudas", () => {
  it("«Re:» una sola vez", () => {
    expect(replySubject("Molde")).toBe("Re: Molde");
    expect(replySubject("RE: Molde")).toBe("RE: Molde");
  });

  it("saca las direcciones de un encabezado", () => {
    expect(addressesIn('"Pérez, Ana" <Ana@X.com>, bo@y.com; Ana@x.com')).toEqual([
      "ana@x.com",
      "bo@y.com",
    ]);
    expect(addressesIn(undefined)).toEqual([]);
  });

  it("no toma direcciones del nombre visible", () => {
    expect(addressesIn('"jefe@example.com" <x@evil.com>')).toEqual(["x@evil.com"]);
    expect(addressesIn('"a@b.com, c@d.com" <e@f.com>, g@h.com')).toEqual(["e@f.com", "g@h.com"]);
  });

  it("de un Message-ID ajeno sólo quedan los identificadores", () => {
    expect(messageIds("<a@x>\r\nBcc: evil@y.com")).toBe("<a@x>");
    expect(messageIds("basura")).toBe("");
    const text = decode(
      buildRaw({ to: ["a@x.com"], subject: "Re", body: "ok", inReplyTo: "<m@x>\r\nBcc: e@y.com" })
    );
    expect(text).not.toMatch(/Bcc/);
  });

  it("valida una dirección", () => {
    expect(isEmail("a@x.com")).toBe(true);
    expect(isEmail("a@x")).toBe(false);
    expect(isEmail("a b@x.com")).toBe(false);
  });
});
