import { describe, expect, it } from "vitest";
import {
  isEmailEnabled,
  notificationEmailHtml,
  sendEmail,
} from "@/lib/mailer";
// Contra la constante y no contra el literal: así un cambio de marca no
// vuelve a romper este test por una razón que no es la que prueba.
import { BRAND_FULL, BRAND_NAME } from "@/config/brand";

describe("mailer", () => {
  it("es no-op y no lanza cuando no está configurado", async () => {
    expect(isEmailEnabled()).toBe(false);
    await expect(
      sendEmail({ to: "x@example.com", subject: "s", html: "<p>h</p>" })
    ).resolves.toBe(false);
  });

  it("arma el HTML con título escapado y botón cuando hay URL", () => {
    const html = notificationEmailHtml("Hola <b>", "cuerpo", "https://app/x");
    expect(html).toContain("Hola &lt;b&gt;");
    expect(html).toContain("https://app/x");
    expect(html).toContain(`Abrir en ${BRAND_NAME}`);
    expect(html).toContain(BRAND_FULL);
  });

  it("no incluye botón cuando no hay URL", () => {
    const html = notificationEmailHtml("t", null, null);
    expect(html).not.toContain(`Abrir en ${BRAND_NAME}`);
  });
});
