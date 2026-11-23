"use client";

import { LOCALE } from "@/lib/utils";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/shared/field";
import { CodeBlock } from "@/components/shared/code-block";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { initialActionState } from "@/lib/action-state";
import {
  generateCredentialAction,
  generateOwnCredentialAction,
  revokeCredentialAction,
  revokeOwnCredentialAction,
} from "@/modules/mcp-credentials/actions";
import type { Option } from "@/modules/projects/form-values";
import { useActionToast } from "@/components/ui/toast";

interface Row {
  id: string;
  label: string;
  hint: string;
  lastUsedAt: Date | null;
  createdAt: Date;
  /** Sólo en la pantalla de administración, que lista las de todos. */
  user?: { id: string; email: string; name: string | null };
}

function Revoke({ id, label, own }: { id: string; label: string; own: boolean }) {
  const router = useRouter();
  const [state, revoke, pending] = useActionState(
    (own ? revokeOwnCredentialAction : revokeCredentialAction).bind(null, id),
    initialActionState
  );
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  return (
    <form action={revoke}>
      <Button
        type="submit"
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-label={`Revocar «${label}»`}
        className="text-[var(--tone-danger-fg)]"
      >
        <Trash2 />
      </Button>
    </form>
  );
}

/**
 * Las credenciales del servidor MCP.
 *
 * Dos usos con el mismo componente: la administración, que emite y revoca las
 * de cualquiera (`people`), y la gestión propia en Settings (`own`), que sólo
 * ve y toca las de quien tiene la sesión. En el modo propio no hay selector de
 * persona: la acción toma a la persona de la sesión.
 */
export function McpCredentials({
  credentials,
  people = [],
  baseUrl,
  own = false,
}: {
  credentials: Row[];
  people?: Option[];
  baseUrl: string;
  own?: boolean;
}) {
  const router = useRouter();
  const [state, generate, pending] = useActionState(
    own ? generateOwnCredentialAction : generateCredentialAction,
    initialActionState as ReturnType<typeof Object> & { token?: string }
  );
  useActionToast(state);
  // El valor sale del resultado de la acción, no de un estado propio: guardarlo
  // aparte sería tener dos fuentes de lo mismo y la regla de efectos lo prohíbe
  // con razón.
  const creado = state.ok ? (state.token ?? null) : null;

  useEffect(() => {
    if (creado) router.refresh();
  }, [creado, router]);

  return (
    <section>
      {own ? (
        <p className="mb-3 max-w-prose text-sm text-muted-foreground">
          Use Roadmap IT from Claude or another assistant with your own credential. It does what you can do in Roadmap IT, nothing more. Create one per computer or client (up to 5), copy it when it is shown — it is shown only once — and revoke the ones you no longer use.
        </p>
      ) : (
        <>
          <h2 className="mb-1 text-sm font-semibold">Remote access credentials</h2>
          <p className="mb-3 max-w-prose text-sm text-muted-foreground">
            One per person, so the audit trail says who did what. Only its fingerprint is stored: it is shown once on creation and cannot be seen again. Revoking deletes it, and deactivating someone cuts their access without revoking anything.
          </p>
        </>
      )}

      <form action={generate} className="mb-4 flex flex-wrap items-end gap-3">
        {!own && (
          <Field label="To" htmlFor="userId" className="min-w-56">
            <Select id="userId" name="userId" defaultValue="">
              <option value="" disabled>
                Pick a person
              </option>
              {people.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Name" htmlFor="label" className="min-w-48">
          <Input id="label" name="label" placeholder="laptop, Claude Code" />
        </Field>
        <Button type="submit" disabled={pending}>
          <KeyRound /> {pending ? "Creating…" : "Create credential"}
        </Button>
      </form>

      {state.message && !state.ok && (
        <p role="alert" className="mb-3 rounded-md border tone-danger px-3 py-2 text-sm">
          {state.message}
        </p>
      )}

      {creado && (
        <div className="mb-4 rounded-lg border tone-warning p-4">
          <p className="text-sm font-medium">
            Copy it now: this is the only time it is shown
          </p>
          <CodeBlock code={creado} />
          <CodeBlock
            label="Client setup"
            code={`{
  "mcpServers": {
    "roadmap": {
      "type": "http",
      "url": "${baseUrl}/api/mcp",
      "headers": { "Authorization": "Bearer ${creado}" }
    }
  }
}`}
          />
        </div>
      )}

      {credentials.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {own
            ? "You have no credentials yet. Create one to use Roadmap IT from your assistant."
            : "No credentials issued. Without one, the server can only be used in local mode."}
        </p>
      ) : (
        <Table>
          <THead>
            <TR>
              {!own && <TH>Person</TH>}
              <TH>Name</TH>
              <TH>Fingerprint</TH>
              <TH>Last used</TH>
              <TH className="w-px" />
            </TR>
          </THead>
          <TBody>
            {credentials.map((c) => (
              <TR key={c.id}>
                {!own && <TD className="text-sm">{c.user?.name ?? c.user?.email}</TD>}
                <TD className="text-sm">{c.label}</TD>
                <TD>
                  <code className="font-mono text-xs text-muted-foreground">
                    …{c.hint}
                  </code>
                </TD>
                <TD className="text-sm text-muted-foreground">
                  {c.lastUsedAt ? (
                    new Date(c.lastUsedAt).toLocaleDateString(LOCALE)
                  ) : (
                    <Badge tone="neutral">never used</Badge>
                  )}
                </TD>
                <TD>
                  <Revoke id={c.id} label={c.label} own={own} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </section>
  );
}
