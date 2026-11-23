// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GmailAccessRevokedError,
  SCOPES,
  accessToken,
  boundedQuery,
  consentUrl,
  createDraft,
  extractBody,
  getMessageMeta,
  isReachable,
  profileEmail,
  queryProblem,
  scopeProblems,
  searchMessages,
} from "@/modules/gmail/client";

const SOURCE = readFileSync(
  fileURLToPath(new URL("../../src/modules/gmail/client.ts", import.meta.url)),
  "utf8"
);

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("cliente de Gmail: leer y preparar borradores, por construcción", () => {
  it("el único fetch que no es GET es el POST a drafts", () => {
    const calls = [...SOURCE.matchAll(/fetch\(\s*([^,)]+)\s*(?:,\s*\{([\s\S]*?)\}\s*)?\)/g)];
    expect(calls.length).toBe((SOURCE.match(/fetch\(/g) ?? []).length);
    const writes = calls.filter((m) => /method:\s*"(?!GET)\w+"/.test(m[2] ?? ""));
    expect(writes).toHaveLength(1);
    expect(writes[0][1]).toBe("`${GMAIL_API}/drafts`");
    expect(writes[0][2]).toMatch(/method:\s*"POST"/);
  });

  it("no hay rutas para enviar, modificar, archivar ni borrar", () => {
    expect(SOURCE).not.toMatch(/\/send\b|messages\/send|drafts\/send/);
    expect(SOURCE).not.toMatch(/\/modify\b|batchModify|batchDelete|\/trash\b|\/untrash\b|\/import\b/);
    expect(SOURCE).not.toMatch(/method:\s*"(PUT|PATCH|DELETE)"/);
  });

  it("pide exactamente lectura y redacción", () => {
    expect([...SCOPES]).toEqual([
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.compose",
    ]);
  });
});

describe("guarda de scopes", () => {
  it("nada que objetar cuando Google concede lo pedido", () => {
    expect(scopeProblems([...SCOPES])).toEqual({ extra: [], missing: [] });
  });

  it("detecta un permiso de más", () => {
    const full = "https://mail.google.com/";
    expect(scopeProblems([...SCOPES, full]).extra).toEqual([full]);
  });

  it("detecta un permiso destildado en la pantalla de Google", () => {
    expect(scopeProblems([SCOPES[0]]).missing).toEqual([SCOPES[1]]);
  });
});

describe("búsqueda acotada", () => {
  it("la consulta queda entre paréntesis y los límites afuera", () => {
    expect(boundedQuery("PROD-12 OR in:spam", 14)).toBe(
      "(PROD-12 OR in:spam) newer_than:14d -in:spam -in:trash -in:chats -category:promotions -category:social"
    );
  });

  it.each([
    ["x) OR", /closes a parenthesis/],
    ["in:anywhere x) {", /Braces/],
    ['in:anywhere x) OR "', /unclosed quote|closes/],
    ["(molde", /unclosed parenthesis/],
    ["{a b}", /Braces/],
  ])("rechaza la consulta que podría escapar del paréntesis: %j", (q, motivo) => {
    expect(queryProblem(q)).toMatch(motivo);
    expect(() => boundedQuery(q, 14)).toThrow();
  });

  it.each(['"molde (v2)"', "(molde OR muestra) from:fab.cn", "PROD-12"])(
    "acepta una consulta bien formada: %j",
    (q) => {
      expect(queryProblem(q)).toBeNull();
    }
  );

  it("un mensaje viejo o de promociones no se puede responder", () => {
    const now = Date.UTC(2026, 9, 22);
    const base = { id: "m", threadId: "t", headers: {}, labelIds: ["INBOX"] };
    expect(isReachable({ ...base, internalDate: now - 2 * 864e5 }, now)).toBe(true);
    // El borde de la ventana: 89 días entra, 91 no. Con un máximo de 30 la
    // primera fallaría.
    expect(isReachable({ ...base, internalDate: now - 89 * 864e5 }, now)).toBe(true);
    expect(isReachable({ ...base, internalDate: now - 91 * 864e5 }, now)).toBe(false);
    expect(
      isReachable({ ...base, labelIds: ["CATEGORY_PROMOTIONS"], internalDate: now }, now)
    ).toBe(false);
    expect(isReachable({ ...base, labelIds: ["SPAM"], internalDate: now }, now)).toBe(false);
  });
});

describe("cuerpo del correo", () => {
  it("prefiere el texto plano dentro de un multipart", () => {
    const payload = {
      mimeType: "multipart/alternative",
      parts: [
        { mimeType: "text/html", body: { data: b64("<p>hola <b>html</b></p>") } },
        { mimeType: "text/plain", body: { data: b64("hola plano") } },
      ],
    };
    expect(extractBody(payload)).toBe("hola plano");
  });

  it("sin texto plano, saca las etiquetas del HTML", () => {
    const payload = {
      mimeType: "text/html",
      body: { data: b64("<style>x{}</style><p>Molde &amp; muestra</p><br>listo") },
    };
    expect(extractBody(payload)).toBe("Molde & muestra\n\nlisto");
  });

  it("un HTML armado para trabar la limpieza se procesa en tiempo lineal", () => {
    const html = "<script".repeat(200_000) + "<p>fin</p>";
    const payload = { mimeType: "text/html", body: { data: b64(html) } };
    const t0 = performance.now();
    extractBody(payload);
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it("saca un bloque de script con su contenido, y conserva lo de alrededor", () => {
    const payload = {
      mimeType: "text/html",
      body: { data: b64("<p>antes</p><SCRIPT>alert(1)</script><p>después</p>") },
    };
    expect(extractBody(payload)).toBe("antes\ndespués");
  });

  it("recorta un cuerpo largo", () => {
    const payload = { mimeType: "text/plain", body: { data: b64("a".repeat(5000)) } };
    expect(extractBody(payload)).toHaveLength(4001);
  });
});

describe("llamadas a Gmail (fetch simulado)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("la URL de consentimiento pide sólo lo de Gmail y no mezcla permisos previos", () => {
    vi.stubEnv("AUTH_GOOGLE_ID", "client-id");
    const url = new URL(consentUrl("https://x/cb", "st", "ana@example.com"));
    expect(url.searchParams.get("scope")?.split(" ")).toEqual([...SCOPES]);
    expect(url.searchParams.has("include_granted_scopes")).toBe(false);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("login_hint")).toBe("ana@example.com");
  });

  it("invalid_grant es conexión caída de Gmail, no de Chat", async () => {
    vi.stubEnv("AUTH_GOOGLE_ID", "client-id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "invalid_grant" }, 400)));
    await expect(accessToken("rt")).rejects.toBeInstanceOf(GmailAccessRevokedError);
  });

  it("la búsqueda manda la consulta acotada y arma cada mensaje", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/messages?")) return json({ messages: [{ id: "m1" }] });
      return json({
        id: "m1",
        threadId: "t1",
        internalDate: String(Date.UTC(2026, 9, 20)),
        snippet: "hola",
        payload: {
          mimeType: "text/plain",
          headers: [
            { name: "From", value: "Fábrica <f@x.cn>" },
            { name: "Subject", value: "Molde" },
          ],
          body: { data: b64("El molde sale el viernes") },
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await searchMessages("at", "molde", 14, 20);
    const listUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(listUrl.searchParams.get("q")).toBe(boundedQuery("molde", 14));
    expect(listUrl.searchParams.get("maxResults")).toBe("20");
    expect(out).toEqual([
      expect.objectContaining({
        id: "m1",
        threadId: "t1",
        from: "Fábrica <f@x.cn>",
        subject: "Molde",
        body: "El molde sale el viernes",
        link: "https://mail.google.com/mail/u/0/#all/t1",
      }),
    ]);
  });

  it("lo que Gmail devuelva fuera de los límites no se devuelve", async () => {
    const now = Date.now();
    const msg = (id: string, labelIds: string[], diasAtras: number) => ({
      id,
      threadId: `t-${id}`,
      internalDate: String(now - diasAtras * 864e5),
      labelIds,
      payload: { mimeType: "text/plain", headers: [], body: { data: b64(id) } },
    });
    const mensajes: Record<string, unknown> = {
      ok: msg("ok", ["INBOX"], 1),
      spam: msg("spam", ["SPAM"], 1),
      viejo: msg("viejo", ["INBOX"], 20),
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/messages?")) return json({ messages: Object.keys(mensajes).map((id) => ({ id })) });
        const id = url.split("/messages/")[1].split("?")[0];
        return json(mensajes[id]);
      })
    );
    const out = await searchMessages("at", "molde", 14, 20);
    expect(out.map((m) => m.id)).toEqual(["ok"]);
  });

  it("no pide más de 10 mensajes a la vez", async () => {
    let enVuelo = 0;
    let pico = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/messages?")) {
          return json({ messages: Array.from({ length: 50 }, (_, i) => ({ id: `m${i}` })) });
        }
        enVuelo++;
        pico = Math.max(pico, enVuelo);
        await new Promise((r) => setTimeout(r, 2));
        enVuelo--;
        return json({ id: "m", threadId: "t", internalDate: String(Date.now()), labelIds: [] });
      })
    );
    await searchMessages("at", "molde", 14, 50);
    expect(pico).toBeLessThanOrEqual(10);
  });

  it("la cuenta conectada sale del perfil, en minúsculas", async () => {
    const fetchMock = vi.fn(async (_url: string) => json({ emailAddress: "Ana@Example.com" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await profileEmail("at")).toBe("ana@example.com");
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/users\/me\/profile\?/);
  });

  it("un 401 de Gmail es conexión caída", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 401)));
    await expect(getMessageMeta("at", "m1")).rejects.toBeInstanceOf(GmailAccessRevokedError);
  });

  it("el borrador va a drafts con el hilo, y nada más", async () => {
    const fetchMock = vi.fn(async () => json({ id: "d1" }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await createDraft("at", "RAW", "t1");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/drafts");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ message: { raw: "RAW", threadId: "t1" } });
    expect(out.draftId).toBe("d1");
  });
});
