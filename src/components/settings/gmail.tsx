"use client";

import { useActionState } from "react";
import { Mail, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/dates";
import { disconnectGmailAction } from "@/modules/gmail/actions";
import type { GmailStatus } from "@/modules/gmail/service";

export interface GmailSettingsProps {
  status: GmailStatus;
  lastUsedAt: string | null;
  /** Resultado del consentimiento, cuando se vuelve de Google. */
  result?: string;
}

const RESULT_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Gmail connected. The assistant can now search your mail and prepare drafts." },
  cancelled: { ok: false, text: "Connection cancelled in Google. Nothing was saved." },
  invalid: { ok: false, text: "The connection link expired or was not yours. Try again." },
  rejected: {
    ok: false,
    text: "Google did not grant exactly reading and drafting, so nothing was saved. Allow both permissions, or ask an administrator to check the consent screen.",
  },
  wrong_account: {
    ok: false,
    text: "That Google account is not the one you use in Roadmap IT. Connect again and pick your Roadmap IT account. Nothing was saved.",
  },
  error: { ok: false, text: "Gmail could not be connected. Try again in a few minutes." },
  disabled: { ok: false, text: "Gmail is not enabled on this instance yet." },
};

/** Qué hace y qué no hace Roadmap IT con el correo. Se muestra antes de conectar. */
function WhatItDoes() {
  return (
    <ul className="max-w-prose list-disc space-y-1 pl-5 text-sm text-muted-foreground">
      <li>
        It <strong>searches</strong> your mail only when the assistant asks with a query, within
        the last 90 days at most, and never in promotions, social, spam, trash or chats.
      </li>
      <li>
        It <strong>prepares drafts</strong>, new or replies, in your Gmail.{" "}
        <strong>It never sends anything</strong>: you review and send them yourself.
      </li>
      <li>No email or draft is stored in Roadmap IT. You can disconnect at any time.</li>
    </ul>
  );
}

export function GmailSettings({ status, lastUsedAt, result }: GmailSettingsProps) {
  const [discState, disconnect, disconnecting] = useActionState(
    disconnectGmailAction,
    initialActionState
  );
  useActionToast(discState);
  const banner = result ? RESULT_MESSAGES[result] : undefined;

  if (status === "disabled") {
    return <p className="text-sm text-muted-foreground">Gmail is not enabled on this instance yet.</p>;
  }

  return (
    <div className="space-y-4">
      {banner && (
        <p
          className={
            banner.ok
              ? "rounded-md border tone-success px-3 py-1.5 text-sm"
              : "rounded-md border tone-danger px-3 py-1.5 text-sm"
          }
        >
          {banner.text}
        </p>
      )}

      {status === "not_connected" && (
        <div className="space-y-3">
          <WhatItDoes />
          <Button asChild>
            <a href="/api/integrations/gmail/connect">
              <Mail /> Connect Gmail
            </a>
          </Button>
        </div>
      )}

      {status === "reconnect_needed" && (
        <div className="space-y-3">
          <p className="rounded-md border tone-warning px-3 py-1.5 text-sm">
            Google revoked access. Nothing is read or drafted until you reconnect.
          </p>
          <Button asChild>
            <a href="/api/integrations/gmail/connect">
              <Mail /> Reconnect
            </a>
          </Button>
        </div>
      )}

      {status === "connected" && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="success">Connected</Badge>
            <span className="text-muted-foreground">
              {lastUsedAt ? `Last used ${formatDateTime(lastUsedAt)}` : "Not used yet"}
            </span>
          </div>
          <WhatItDoes />
          <form action={disconnect}>
            <Button type="submit" variant="outline" disabled={disconnecting}>
              <Unplug /> {disconnecting ? "Disconnecting…" : "Disconnect"}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
