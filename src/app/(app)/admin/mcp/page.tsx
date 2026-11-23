import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/rbac/session";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CodeBlock } from "@/components/shared/code-block";
import { TOOLS } from "@mcp/tools";
import { listAllCredentials } from "@/modules/mcp-credentials/queries";
import { listActiveUsers } from "@/modules/users/queries";
import { McpCredentials } from "@/components/admin/mcp-credentials";
import { groupTools, summarizeTools } from "@mcp/inventory";

export const metadata: Metadata = { title: "MCP server" };

export default async function McpAdminPage() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");

  const { readOnly, write } = groupTools(summarizeTools(TOOLS));
  const [credentials, people] = await Promise.all([
    listAllCredentials(),
    listActiveUsers(),
  ]);
  // Se arma desde el entorno para que el snippet sirva copiado tal cual, en
  // lugar de decir "reemplazá esto por tu dominio".
  const baseUrl = process.env.AUTH_URL ?? "https://roadmap.example.com";

  return (
    <div className="space-y-8">
      <PageHeader
        title="MCP server"
        description="The surface an assistant uses to operate Roadmap IT. It talks to the domain through the modules, not to the database, so it inherits every rule that already exists and every write is audited under a person's name."
      />

      <section>
        <h2 className="mb-1 text-sm font-semibold">How it is configured</h2>
        <p className="mb-3 max-w-prose text-sm text-muted-foreground">
          The client talks to this very application with a credential: no copy of the project, nothing to install and no database access. What each person sees and can write comes from their own identity, so the credential grants no permissions: it inherits them.
        </p>
        <CodeBlock
          label="Client setup"
          code={`{
  "mcpServers": {
    "roadmap": {
      "type": "http",
      "url": "${baseUrl}/api/mcp",
      "headers": { "Authorization": "Bearer <tu-credencial>" }
    }
  }
}`}
        />
      </section>

      <McpCredentials
        credentials={credentials}
        people={people.map((p) => ({
          value: p.id,
          label: p.name ?? p.email ?? p.id,
        }))}
        baseUrl={baseUrl}
      />

      <section>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
          <h2 className="text-sm font-semibold">
            Available tools ({readOnly.length + write.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            {readOnly.length} read · {write.length} write · none delete
          </p>
        </div>
        {/* La tabla se deriva del código: si se agrega una tool, aparece acá sin
            que nadie tenga que acordarse de actualizar esta pantalla. */}
        <Table>
          <THead>
            <TR>
              <TH>Tool</TH>
              <TH>What it does</TH>
              <TH>Parameters</TH>
              <TH>Access</TH>
            </TR>
          </THead>
          <TBody>
            {[...readOnly, ...write].map((t) => (
              <TR key={t.name}>
                <TD className="align-top">
                  <code className="font-mono text-xs font-medium">{t.name}</code>
                  <p className="text-xs text-muted-foreground">{t.title}</p>
                </TD>
                <TD className="max-w-md align-top text-sm">{t.description}</TD>
                <TD className="align-top">
                  {t.inputs.length === 0 ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {t.inputs.map((i) => (
                        <code
                          key={i}
                          className="rounded bg-muted px-1 py-0.5 font-mono text-2xs"
                        >
                          {i}
                        </code>
                      ))}
                    </div>
                  )}
                </TD>
                <TD className="align-top">
                  {t.readOnly ? (
                    <Badge tone="info">read</Badge>
                  ) : (
                    <Badge tone="warning">write</Badge>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Worth knowing</h2>
        <ul className="max-w-prose list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>
            <span className="text-foreground">
              People are given by email, not by identifier.
            </span>{" "}
            An assistant has no way to guess cuids, and the email is what a person
            types.
          </li>
          <li>
            <span className="text-foreground">Ids are cuids.</span> Get them from the read tools; building them does not work.
          </li>
          <li>
            <span className="text-foreground">
              No delete operation is exposed.
            </span>{" "}
            It is a decision of the capability specification, not an oversight.
          </li>
          <li>
            <span className="text-foreground">
              Start with <code className="font-mono text-xs">whoami</code>.
            </span>{" "}
            It reports which identity writes, which squad bounds
            the reads, and whether email is enabled.
          </li>
          <li>
            <span className="text-foreground">
              Writes go through the domain.
            </span>{" "}
            They inherit the rules that already exist: every top-level task
            needs a phase, subtasks are the last level, the sprint comes from
            the due date unless pinned, and the actual dates are sealed by the
            status change.
          </li>
        </ul>
      </section>
    </div>
  );
}
