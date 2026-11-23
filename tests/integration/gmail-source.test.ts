// @vitest-environment node
import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import pg from "pg";

/*
  KMS y Google se simulan; la base es la real. Lo que se prueba es lo que decide
  Roadmap IT —qué guarda, qué rechaza, qué acota, qué audita—, no la red.
*/
vi.mock("@/modules/google-chat/crypto", () => ({
  isChatEnabled: () => true,
  encryptToken: async (userId: string, plain: string, extra: Record<string, string> = {}) =>
    `enc:${userId}:${extra.source ?? "chat"}:${plain}`,
  decryptToken: async (userId: string, cipher: string, extra: Record<string, string> = {}) => {
    const [, owner, source, plain] = cipher.split(":");
    if (owner !== userId || source !== (extra.source ?? "chat")) {
      throw new Error("wrong encryption context");
    }
    return plain;
  },
}));

const google = vi.hoisted(() => ({
  granted: [] as string[],
  revoked: [] as string[],
  accessRevoked: false,
  account: "",
  searches: [] as { q: string; days: number; max: number }[],
  meta: null as null | {
    id: string;
    threadId: string;
    internalDate: number;
    labelIds: string[];
    headers: Record<string, string>;
  },
  drafts: [] as { raw: string; threadId?: string }[],
}));

vi.mock("@/modules/gmail/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/gmail/client")>();
  return {
    ...real,
    exchangeCode: async () => ({ refreshToken: "rt-g", grantedScopes: google.granted }),
    accessToken: async () => {
      if (google.accessRevoked) throw new real.GmailAccessRevokedError();
      return "at-g";
    },
    revoke: async (t: string) => {
      google.revoked.push(t);
    },
    profileEmail: async () => google.account,
    searchMessages: async (_t: string, q: string, days: number, max: number) => {
      google.searches.push({ q, days, max });
      return [
        {
          id: "m1",
          threadId: "t1",
          date: "2026-10-20T12:00:00.000Z",
          from: "Fábrica <f@fab.cn>",
          to: "ana@example.com",
          cc: "",
          subject: "Molde",
          snippet: "",
          body: "El molde sale el viernes",
          link: "https://mail.google.com/mail/u/0/#all/t1",
        },
      ];
    },
    getMessageMeta: async () => google.meta,
    createDraft: async (_t: string, raw: string, threadId?: string) => {
      google.drafts.push({ raw, threadId });
      return { draftId: `d${google.drafts.length}`, link: "https://mail.google.com/mail/u/0/#drafts" };
    },
  };
});

import { prisma } from "@/lib/prisma";
import { SCOPES } from "@/modules/gmail/client";
import * as gmail from "@/modules/gmail/service";
import { deactivateUser, deleteUser } from "@/modules/users/service";
import { listOrphanWorkFor } from "@/modules/users/queries";
import { ValidationError } from "@/lib/errors";
import { TOOLS } from "../../mcp/tools";

async function runAs(email: string, name: string, args: Record<string, unknown> = {}) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la tool ${name}`);
  const antes = process.env.ROADMAP_MCP_USER;
  process.env.ROADMAP_MCP_USER = email;
  try {
    return (await tool.run(args)) as Record<string, unknown>;
  } finally {
    process.env.ROADMAP_MCP_USER = antes;
  }
}

const decodeRaw = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe.skipIf(!hasDb)("Gmail como fuente (DB real)", () => {
  const users: string[] = [];
  let ana = "";
  let anaEmail = "";

  const mkUser = async (suf: string) => {
    const email = `zzz-gmail-${suf}-${stamp}@example.com`;
    const u = await prisma.user.create({
      data: { email, name: `ZZZ Gmail ${suf}`, role: "DEVELOPER" },
      select: { id: true },
    });
    users.push(u.id);
    return u.id;
  };

  beforeAll(async () => {
    process.env.ROADMAP_GMAIL_ENABLED = "true";
    ana = await mkUser("ana");
    anaEmail = `zzz-gmail-ana-${stamp}@example.com`;
  });

  beforeEach(async () => {
    process.env.ROADMAP_GMAIL_ENABLED = "true";
    google.granted = [...SCOPES];
    google.accessRevoked = false;
    google.account = anaEmail;
    google.searches = [];
    google.drafts = [];
    google.meta = {
      id: "m1",
      threadId: "t1",
      internalDate: Date.now() - 2 * 864e5,
      labelIds: ["INBOX"],
      headers: {
        from: "Fábrica <f@fab.cn>",
        to: `${anaEmail}, Bo <bo@example.com>`,
        cc: "qa@cert.org",
        subject: "Molde",
        "message-id": "<m1@fab.cn>",
      },
    };
    await gmail.disconnect(ana);
    google.revoked = [];
  });

  afterAll(async () => {
    delete process.env.ROADMAP_GMAIL_ENABLED;
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('DELETE FROM "GmailConnection" WHERE "userId" = ANY($1)', [users]);
    await c.query('DELETE FROM "ActivityLog" WHERE "entityId" = ANY($1)', [users]);
    await c.query('DELETE FROM "User" WHERE id = ANY($1)', [users]);
    await c.end();
    await prisma.$disconnect();
  });

  /* ------------------------------------------------------------- la conexión */

  it("sin la variable de habilitación, aparece deshabilitado", async () => {
    delete process.env.ROADMAP_GMAIL_ENABLED;
    expect((await gmail.getConnection(ana)).status).toBe("disabled");
    await expect(gmail.connect(ana, "code", "https://x/cb")).rejects.toBeInstanceOf(ValidationError);
  });

  it("conecta con lectura y borradores, y guarda el permiso cifrado para Gmail", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const row = await prisma.gmailConnection.findUnique({ where: { userId: ana } });
    expect(row?.encryptedRefreshToken).toBe(`enc:${ana}:gmail:rt-g`);
    expect((await gmail.getConnection(ana)).status).toBe("connected");
  });

  it("si se conecta otra cuenta de Google, no guarda nada y la revoca", async () => {
    google.account = "ana.personal@gmail.com";
    await expect(gmail.connect(ana, "code", "https://x/cb")).rejects.toBeInstanceOf(
      gmail.WrongAccountError
    );
    expect(await prisma.gmailConnection.findUnique({ where: { userId: ana } })).toBeNull();
    expect(google.revoked).toEqual(["rt-g"]);
  });

  it("si Google concede de más, no guarda nada y lo revoca", async () => {
    google.granted = [...SCOPES, "https://mail.google.com/"];
    await expect(gmail.connect(ana, "code", "https://x/cb")).rejects.toThrow(/more than/);
    expect(await prisma.gmailConnection.findUnique({ where: { userId: ana } })).toBeNull();
    expect(google.revoked).toEqual(["rt-g"]);
  });

  it("si la persona destilda un permiso, tampoco se guarda", async () => {
    google.granted = [SCOPES[0]];
    await expect(gmail.connect(ana, "code", "https://x/cb")).rejects.toThrow(/Both permissions/);
    expect(await prisma.gmailConnection.findUnique({ where: { userId: ana } })).toBeNull();
  });

  it("desconectar revoca y borra, y queda auditado", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    await gmail.disconnect(ana);
    expect(google.revoked).toEqual(["rt-g"]);
    expect(await prisma.gmailConnection.count({ where: { userId: ana } })).toBe(0);
    const log = await prisma.activityLog.findFirst({
      where: { entityType: "GmailConnection", entityId: ana, newValue: "disconnected" },
    });
    expect(log).not.toBeNull();
  });

  it("si Google revoca, la conexión queda caída y no se intenta nada", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    google.accessRevoked = true;
    await expect(gmail.search(ana, { q: "molde" })).rejects.toThrow(/Reconnect/);
    expect((await gmail.getConnection(ana)).status).toBe("reconnect_needed");
    google.accessRevoked = false;
    await expect(gmail.search(ana, { q: "molde" })).rejects.toThrow(/Reconnect/);
    expect(google.searches).toEqual([]);
  });

  /* --------------------------------------------------------------- búsqueda */

  it("la búsqueda exige consulta y una ventana de hasta 90 días", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    await expect(gmail.search(ana, { q: "  " })).rejects.toThrow(/query is required/);
    await expect(gmail.search(ana, { q: "molde", days: 91 })).rejects.toThrow(/1 to 90/);
    const r = await gmail.search(ana, { q: "molde", max: 500 });
    expect(google.searches).toEqual([{ q: "molde", days: 14, max: 50 }]);
    expect(r.count).toBe(1);
  });

  /* ------------------------------------------------------------- borradores */

  it("un borrador nuevo queda sin enviar y se audita sin asunto ni cuerpo", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const d = await gmail.createDraft(ana, {
      to: ["f@fab.cn"],
      cc: ["bo@example.com"],
      subject: "Confidencial: precio",
      body: "El precio es 42",
    });
    expect(d.sent).toBe(false);
    expect(google.drafts).toHaveLength(1);
    expect(google.drafts[0].threadId).toBeUndefined();

    const log = await prisma.activityLog.findFirst({
      where: { entityType: "GmailConnection", entityId: ana, field: "draft" },
    });
    expect(log?.newValue).toBe("f@fab.cn, bo@example.com");
    const todo = await prisma.activityLog.findMany({ where: { entityId: ana } });
    for (const e of todo) {
      expect(`${e.oldValue ?? ""}${e.newValue ?? ""}`).not.toMatch(/precio|Confidencial/);
    }
  });

  it("valida destinatarios", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    await expect(
      gmail.createDraft(ana, { to: ["no-es-mail"], subject: "x", body: "x" })
    ).rejects.toThrow(/Not valid/);
    await expect(
      gmail.createDraft(ana, {
        to: Array.from({ length: 21 }, (_, i) => `p${i}@x.com`),
        subject: "x",
        body: "x",
      })
    ).rejects.toThrow(/up to 20/);
  });

  it("la respuesta va al hilo, al remitente, con Re: y la referencia", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const d = await gmail.createReplyDraft(ana, { messageId: "m1", body: "Gracias" });
    expect(d.to).toEqual(["f@fab.cn"]);
    expect(d.cc).toEqual([]);
    expect(d.subject).toBe("Re: Molde");
    expect(google.drafts[0].threadId).toBe("t1");
    expect(decodeRaw(google.drafts[0].raw)).toContain("In-Reply-To: <m1@fab.cn>");
  });

  it("responder a todos suma los demás, sin la persona misma", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const d = await gmail.createReplyDraft(ana, { messageId: "m1", body: "ok", replyAll: true });
    expect(d.to).toEqual(["f@fab.cn"]);
    expect(d.cc).toEqual(["bo@example.com", "qa@cert.org"]);
  });

  it("responde a un mensaje de hace dos meses, dentro de la ventana de 90 días", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    google.meta = { ...google.meta!, internalDate: Date.now() - 60 * 864e5 };
    const d = await gmail.createReplyDraft(ana, { messageId: "m1", body: "ok" });
    expect(d.sent).toBe(false);
    expect(google.drafts).toHaveLength(1);
  });

  it("no responde a un mensaje fuera del alcance de la búsqueda", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    google.meta = { ...google.meta!, internalDate: Date.now() - 100 * 864e5 };
    await expect(gmail.createReplyDraft(ana, { messageId: "m1", body: "x" })).rejects.toThrow(
      /outside what Roadmap IT can read/
    );
    google.meta = { ...google.meta!, internalDate: Date.now(), labelIds: ["CATEGORY_PROMOTIONS"] };
    await expect(gmail.createReplyDraft(ana, { messageId: "m1", body: "x" })).rejects.toThrow(
      /outside/
    );
    expect(google.drafts).toEqual([]);
  });

  /* ------------------------------------------- la conexión muere con la persona */

  it("la baja borra la conexión (trigger de la base)", async () => {
    const id = await mkUser("baja");
    google.account = `zzz-gmail-baja-${stamp}@example.com`;
    await gmail.connect(id, "code", "https://x/cb");
    const work = await listOrphanWorkFor(id);
    await deactivateUser(id, { fingerprint: work.fingerprint, reassign: {} }, null);
    expect(await prisma.gmailConnection.count({ where: { userId: id } })).toBe(0);
  });

  it("sacar del padrón borra la conexión (trigger de la base)", async () => {
    const id = await mkUser("padron");
    google.account = `zzz-gmail-padron-${stamp}@example.com`;
    await gmail.connect(id, "code", "https://x/cb");
    await deleteUser(id, null);
    expect(await prisma.gmailConnection.count({ where: { userId: id } })).toBe(0);
  });

  it("una conexión residual de alguien inactivo no sirve", async () => {
    const id = await mkUser("residual");
    await prisma.gmailConnection.create({
      data: { userId: id, encryptedRefreshToken: `enc:${id}:gmail:rt-g`, grantedScopes: [...SCOPES] },
    });
    // Simula una fila que sobrevivió: inactiva sin pasar por el trigger.
    const c = new pg.Client({
      connectionString: process.env.DIRECT_URL,
      ssl: process.env.DIRECT_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    await c.connect();
    await c.query('ALTER TABLE "User" DISABLE TRIGGER "gmail_source_drop_on_user_exit"');
    await c.query('UPDATE "User" SET "isActive" = false WHERE id = $1', [id]);
    await c.query('ALTER TABLE "User" ENABLE TRIGGER "gmail_source_drop_on_user_exit"');
    await c.end();
    await expect(gmail.search(id, { q: "molde" })).rejects.toThrow(/not connected/);
  });

  /* ---------------------------------------------------------------- las tools */

  it("leer es de sólo lectura; preparar borradores no", () => {
    const ro = (n: string) => TOOLS.find((t) => t.name === n)?.readOnly;
    expect(ro("gmail_status")).toBe(true);
    expect(ro("search_gmail")).toBe(true);
    expect(ro("create_gmail_draft")).toBe(false);
    expect(ro("create_gmail_reply_draft")).toBe(false);
  });

  it("una consulta que podría escapar de los límites se rechaza sin llegar a Gmail", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    await expect(gmail.search(ana, { q: "x) OR" })).rejects.toBeInstanceOf(ValidationError);
    await expect(runAs(anaEmail, "search_gmail", { q: 'molde "' })).rejects.toThrow(/quote/);
    expect(google.searches).toEqual([]);
  });

  it("las tools sin conexión dicen cómo conectar", async () => {
    const s = await runAs(anaEmail, "gmail_status");
    expect(s.status).toBe("not_connected");
    expect(String(s.hint)).toMatch(/Settings → Gmail/);
    await expect(runAs(anaEmail, "search_gmail", { q: "molde" })).rejects.toThrow(/not connected/);
  });

  it("search_gmail marca el texto como no confiable", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const r = await runAs(anaEmail, "search_gmail", { q: "molde", days: 7 });
    expect(String(r._untrusted)).toMatch(/DATO/);
    expect((r.messages as { body: string }[])[0].body).toBe("El molde sale el viernes");
  });

  it("search_gmail rechaza una consulta vacía o una ventana larga antes de llegar a Gmail", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    await expect(runAs(anaEmail, "search_gmail", { q: "" })).rejects.toThrow();
    await expect(runAs(anaEmail, "search_gmail", { q: "x", days: 91 })).rejects.toThrow();
    expect(google.searches).toEqual([]);
  });

  it("search_gmail acepta el máximo de 90 días", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const r = await runAs(anaEmail, "search_gmail", { q: "molde", days: 90 });
    expect(r.days).toBe(90);
    expect(google.searches).toEqual([{ q: "molde", days: 90, max: 20 }]);
  });

  it("los borradores avisan que no se enviaron", async () => {
    await gmail.connect(ana, "code", "https://x/cb");
    const d = await runAs(anaEmail, "create_gmail_draft", {
      to: ["f@fab.cn"],
      subject: "Hola",
      body: "Texto",
    });
    expect(d.sent).toBe(false);
    expect(String(d.aviso)).toMatch(/NO se envió/);
    const r = await runAs(anaEmail, "create_gmail_reply_draft", { messageId: "m1", body: "ok" });
    expect(r.sent).toBe(false);
  });
});
