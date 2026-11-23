// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ChatAccessRevokedError,
  SCOPES,
  accessToken,
  consentUrl,
  listMessages,
  listMemberNames,
  listSpaces,
  unexpectedScopes,
} from "@/modules/google-chat/client";

const SOURCE = readFileSync(
  fileURLToPath(new URL("../../src/modules/google-chat/client.ts", import.meta.url)),
  "utf8"
);

/** Cada `fetch(...)` del archivo con su primer argumento y si declara método. */
function fetchCalls(src: string) {
  const calls: { target: string; method: string | null }[] = [];
  const re = /fetch\(\s*([^,)]+)\s*(?:,\s*\{([\s\S]*?)\}\s*)?\)/g;
  for (const m of src.matchAll(re)) {
    const method = m[2]?.match(/method:\s*"(\w+)"/)?.[1] ?? null;
    calls.push({ target: m[1].trim(), method });
  }
  return calls;
}

describe("cliente de Google Chat: sólo lectura por construcción", () => {
  it("contra Chat sólo hay GETs; los POST van a OAuth", () => {
    const calls = fetchCalls(SOURCE);
    expect(calls.length).toBeGreaterThan(0);
    // Un `fetch` que la expresión no reconozca pasaría sin revisar: tienen que
    // ser todos los del archivo.
    expect(calls.length).toBe((SOURCE.match(/fetch\(/g) ?? []).length);
    for (const c of calls) {
      if (c.method === null || c.method === "GET") continue;
      // Todo lo que no es GET tiene que ir a los endpoints de OAuth.
      expect(["TOKEN_URL", "REVOKE_URL"]).toContain(c.target);
      expect(c.method).toBe("POST");
    }
  });

  it("no hay verbos de escritura en ningún lado del archivo", () => {
    expect(SOURCE).not.toMatch(/method:\s*"(PUT|PATCH|DELETE)"/);
    // Ni rutas de escritura de la API de Chat.
    expect(SOURCE).not.toMatch(/messages\.create|:create|\/messages\/[^`"]*:update/);
  });

  it("pide exactamente los tres scopes de lectura", () => {
    expect(SCOPES).toHaveLength(3);
    for (const s of SCOPES) expect(s).toMatch(/\.readonly$/);
  });
});

describe("guarda de scopes", () => {
  it("vacío cuando Google concede sólo lo pedido", () => {
    expect(unexpectedScopes([...SCOPES])).toEqual([]);
  });

  it("detecta un permiso de escritura", () => {
    expect(
      unexpectedScopes([...SCOPES, "https://www.googleapis.com/auth/chat.messages.create"])
    ).toEqual(["https://www.googleapis.com/auth/chat.messages.create"]);
  });

  it("detecta un permiso ajeno a Chat", () => {
    expect(unexpectedScopes(["openid", SCOPES[0]])).toEqual(["openid"]);
  });
});

describe("llamadas a Google (fetch simulado)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("la URL de consentimiento no mezcla permisos previos", () => {
    vi.stubEnv("AUTH_GOOGLE_ID", "client-id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "secret");
    const url = new URL(consentUrl("https://x/cb", "st"));
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.has("include_granted_scopes")).toBe(false);
    expect(url.searchParams.get("scope")?.split(" ")).toEqual([...SCOPES]);
  });

  it("invalid_grant se traduce en conexión caída", async () => {
    vi.stubEnv("AUTH_GOOGLE_ID", "client-id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "invalid_grant" }, 400)));
    await expect(accessToken("rt")).rejects.toBeInstanceOf(ChatAccessRevokedError);
  });

  it("listSpaces deja afuera los mensajes directos", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          spaces: [
            { name: "spaces/A", displayName: "NPI China", spaceType: "SPACE" },
            { name: "spaces/B", displayName: "", spaceType: "GROUP_CHAT" },
            { name: "spaces/C", spaceType: "DIRECT_MESSAGE" },
          ],
        })
      )
    );
    expect(await listSpaces("tok")).toEqual([
      { name: "spaces/A", displayName: "NPI China", spaceType: "SPACE" },
      { name: "spaces/B", displayName: "spaces/B", spaceType: "GROUP_CHAT" },
    ]);
  });

  it("listMessages filtra por fecha, respeta el límite y arma el enlace al hilo", async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      json({
        messages: [
          {
            name: "spaces/A/messages/1",
            createTime: "2026-09-24T10:00:00Z",
            text: "RFQ enviado",
            sender: { name: "users/9" },
            thread: { name: "spaces/A/threads/T1" },
          },
          { name: "spaces/A/messages/2", createTime: "2026-09-23T10:00:00Z", text: "otro" },
        ],
        nextPageToken: "more",
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const since = new Date("2026-09-11T00:00:00Z");
    const out = await listMessages("tok", "spaces/A", since, 1);

    expect(out).toHaveLength(1);
    expect(out[0].link).toBe("https://chat.google.com/room/A/T1");
    expect(out[0].senderDisplayName).toBeNull();
    // Una sola página: con el límite cubierto no se sigue paginando.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe("/v1/spaces/A/messages");
    expect(url.searchParams.get("filter")).toBe(`createTime > "${since.toISOString()}"`);
  });

  it("listMemberNames devuelve los nombres de las personas, sin bots ni vacíos", async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      json({
        memberships: [
          { member: { displayName: "Pedro Luna", type: "HUMAN" } },
          { member: { displayName: "Roadmap IT", type: "BOT" } },
          { member: { type: "HUMAN" } },
          { member: { displayName: " Sofía Méndez ", type: "HUMAN" } },
        ],
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await listMemberNames("tok", "spaces/G")).toEqual(["Pedro Luna", "Sofía Méndez"]);
    expect(new URL(fetchMock.mock.calls[0][0]).pathname).toBe("/v1/spaces/G/members");
  });

  it("un 401 de Chat es conexión caída", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 401)));
    await expect(listSpaces("tok")).rejects.toBeInstanceOf(ChatAccessRevokedError);
  });
});
