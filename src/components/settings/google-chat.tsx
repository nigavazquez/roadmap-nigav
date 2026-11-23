"use client";

import { useActionState, useMemo, useState } from "react";
import { MessageSquare, Search, Unplug } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/dates";
import {
  disconnectChatAction,
  saveChatSpacesAction,
} from "@/modules/google-chat/actions";
import type { ChatStatus } from "@/modules/google-chat/service";

export interface GoogleChatSettingsProps {
  status: ChatStatus;
  lastUsedAt: string | null;
  /** Los espacios que Google devuelve para la persona. Vacío si no se pudo pedir. */
  available: { name: string; displayName: string; spaceType: string; members?: string[] }[];
  chosen: string[];
  /** Resultado del consentimiento, cuando se vuelve de Google. */
  result?: string;
}

const RESULT_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Google Chat connected. Now choose which spaces Roadmap IT can read." },
  cancelled: { ok: false, text: "Connection cancelled in Google. Nothing was saved." },
  invalid: { ok: false, text: "The connection link expired or was not yours. Try again." },
  rejected: {
    ok: false,
    text: "Google granted more than read-only access, so nothing was saved. Ask an administrator to check the consent screen.",
  },
  error: { ok: false, text: "Google Chat could not be connected. Try again in a few minutes." },
  disabled: { ok: false, text: "Google Chat is not enabled on this instance yet." },
};

export function GoogleChatSettings(props: GoogleChatSettingsProps) {
  const { status, lastUsedAt, available, chosen, result } = props;
  const [saveState, save, saving] = useActionState(saveChatSpacesAction, initialActionState);
  const [discState, disconnect, disconnecting] = useActionState(
    disconnectChatAction,
    initialActionState
  );
  useActionToast(saveState);
  useActionToast(discState);
  const banner = result ? RESULT_MESSAGES[result] : undefined;
  const [query, setQuery] = useState("");
  // Lo elegido que Google ya no devuelve no tiene casilla ni se manda al
  // guardar: contarlo mostraría una selección que no existe.
  const [picked, setPicked] = useState(
    () => new Set(chosen.filter((name) => available.some((s) => s.name === name)))
  );

  // Lo elegido va primero: es lo que la persona vuelve a mirar.
  const ordered = useMemo(
    () =>
      [...available].sort(
        (a, b) => Number(chosen.includes(b.name)) - Number(chosen.includes(a.name))
      ),
    [available, chosen]
  );
  const q = normalize(query.trim());
  const shown = useMemo(
    () =>
      q
        ? ordered.filter(
            (s) =>
              normalize(s.displayName).includes(q) ||
              (s.members ?? []).some((m) => normalize(m).includes(q))
          )
        : ordered,
    [ordered, q]
  );
  const shownNames = useMemo(() => new Set(shown.map((s) => s.name)), [shown]);
  const visibles = shown.length;
  // El botón actúa sobre lo visible: con filtro, solo sobre lo que coincide.
  const allShownPicked = visibles > 0 && shown.every((s) => picked.has(s.name));
  const toggleShown = () =>
    setPicked((prev) => {
      // Se decide sobre `prev`, no sobre el render: dos clics seguidos se anulan.
      const deselect = shown.every((s) => prev.has(s.name));
      const next = new Set(prev);
      for (const s of shown) {
        if (deselect) next.delete(s.name);
        else next.add(s.name);
      }
      return next;
    });

  if (status === "disabled") {
    return (
      <p className="text-sm text-muted-foreground">
        Google Chat is not enabled on this instance yet.
      </p>
    );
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
          <p className="max-w-prose text-sm text-muted-foreground">
            Roadmap IT asks Google for <strong>read-only</strong> access. It reads only the spaces you
            choose, never direct messages, and does not store any message. You can disconnect at
            any time.
          </p>
          <Button asChild>
            <a href="/api/integrations/google-chat/connect">
              <MessageSquare /> Connect Google Chat
            </a>
          </Button>
        </div>
      )}

      {status === "reconnect_needed" && (
        <div className="space-y-3">
          <p className="rounded-md border tone-warning px-3 py-1.5 text-sm">
            Google revoked access. Nothing is read until you reconnect; your chosen spaces are kept.
          </p>
          <Button asChild>
            <a href="/api/integrations/google-chat/connect">
              <MessageSquare /> Reconnect
            </a>
          </Button>
        </div>
      )}

      {status === "connected" && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="success">Connected</Badge>
            <span className="text-muted-foreground">
              {lastUsedAt ? `Last read ${formatDateTime(lastUsedAt)}` : "Not read yet"}
            </span>
          </div>

          <form action={save} className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Choose the spaces that are about projects. Anything left unchecked is never read.
            </p>
            {available.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Google returned no spaces or group chats for your account.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-full max-w-sm">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search spaces or people"
                      aria-label="Search spaces or people"
                      className="pl-8"
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {picked.size} selected · {q ? `${visibles} of ${available.length} shown` : `${available.length} available`}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={toggleShown}
                    disabled={visibles === 0}
                  >
                    {allShownPicked
                      ? q ? "Deselect shown" : "Deselect all"
                      : q ? "Select shown" : "Select all"}
                  </Button>
                </div>
                {/* Lo que el filtro esconde se oculta y no se desmonta: así lo
                    tildado sigue viajando en el formulario al guardar. */}
                <ul className="grid max-h-96 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {ordered.map((s) => (
                    <li key={s.name} hidden={!shownNames.has(s.name)}>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name="space"
                          value={s.name}
                          checked={picked.has(s.name)}
                          onChange={(e) =>
                            setPicked((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(s.name);
                              else next.delete(s.name);
                              return next;
                            })
                          }
                        />
                        <span className="truncate" title={s.displayName}>
                          {s.displayName}
                        </span>
                        {s.spaceType === "GROUP_CHAT" && (
                          <span className="shrink-0 text-xs text-muted-foreground">group chat</span>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
                {q && visibles === 0 && (
                  <p className="text-sm text-muted-foreground">Nothing matches “{query}”.</p>
                )}
              </>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </form>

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

/** Búsqueda sin distinguir mayúsculas ni tildes: "fabrica" encuentra "Fábrica". */
function normalize(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
