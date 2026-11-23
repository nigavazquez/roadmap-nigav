import type { Metadata } from "next";
import { requireUser } from "@/lib/rbac/session";
import { can } from "@/lib/rbac/permissions";
import { listEstimationFactors } from "@/modules/estimation/queries";
import { PageHeader } from "@/components/shared/page-header";
import { ComingSoon } from "@/components/shared/coming-soon";
import { CollapsibleCard } from "@/components/ui/collapsible-card";
import { Table, TBody, TH, THead, TR } from "@/components/ui/table";
import { EstimationFactorRow } from "@/components/settings/estimation-factors";
import { SprintsSettings } from "@/components/settings/sprints";
import { RecomputeDerived } from "@/components/settings/recompute";
import { ProcessTemplatesSettings } from "@/components/settings/process-templates";
import { GoogleChatSettings } from "@/components/settings/google-chat";
import { availableSpaces, getConnection } from "@/modules/google-chat/service";
import { GmailSettings } from "@/components/settings/gmail";
import { McpCredentials } from "@/components/admin/mcp-credentials";
import { listCredentials } from "@/modules/mcp-credentials/queries";
import { getConnection as getGmailConnection } from "@/modules/gmail/service";
import {
  listTemplates,
  writableTribes,
} from "@/modules/process-templates/queries";
import { scopeFor } from "@/lib/scope";
import { prisma } from "@/lib/prisma";
import {
  listSprintYears,
  listSprintsForSettings,
} from "@/modules/sprints/queries";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ chat?: string; gmail?: string }>;
}) {
  const user = await requireUser();
  const { chat: chatResult, gmail: gmailResult } = await searchParams;
  const canManage = can("settings:manage", { globalRole: user.role });
  // El reloj se lee una vez acá y no en el JSX: leerlo durante el render es
  // impuro, y además así el servidor y el cliente comparten el mismo instante.
  const ahora = new Date();
  const [factors, sprints, sprintYears] = await Promise.all([
    listEstimationFactors(),
    listSprintsForSettings(),
    listSprintYears(),
  ]);

  /*
    El catálogo de procesos se recorta por tribu, no por el permiso general de
    configuración: quien conduce una tribu define su proceso aunque no
    administre el sistema. La administración, que no tiene tribu, ve todas.
  */
  const row = await prisma.user.findFirst({
    where: { id: user.id },
    select: { squadId: true, squad: { select: { tribes: true } } },
  });
  const scope = await scopeFor({ squadId: row?.squadId ?? null, role: user.role });
  const misTribus = row?.squad?.tribes ?? [];
  const templates = await listTemplates(
    scope.squadIds === null ? null : misTribus
  );
  const tribusEditables = writableTribes(user.role, misTribus);
  const puedeDefinirProcesos = can("template:manage", { globalRole: user.role });
  // De Developer para arriba cada uno maneja sus llaves; el Stakeholder no ve la sección.
  const puedeTenerCredencial = can("mcp:credential:self", { globalRole: user.role });
  const misCredenciales = puedeTenerCredencial ? await listCredentials(user.id) : [];
  const baseUrl = process.env.AUTH_URL ?? "https://roadmap.example.com";

  /*
    La conexión a Chat es de cada persona. La lista para elegir se le pide a
    Google en el momento; si falla (Google revocó, KMS no responde), la
    pantalla se muestra igual con lo que se sabe y el estado lo dice.
  */
  const gmailNow = await getGmailConnection(user.id);
  let chatNow = await getConnection(user.id);
  let chatAvailable: Awaited<ReturnType<typeof availableSpaces>> = [];
  if (chatNow.status === "connected") {
    try {
      chatAvailable = await availableSpaces(user.id);
    } catch {
      // Pedir la lista puede marcar la conexión como caída: se relee el estado.
      chatNow = await getConnection(user.id);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Statuses, categories and general system parameters."
      />

      <CollapsibleCard
        title="Sprints"
        description={
          <>
            The cadence is fortnightly and numbering runs per year: the first one starting in January is number 1, instead of carrying a running number that places nobody. It is the same rule used to renumber what arrives from Azure DevOps, so the two paths do not collide.
          </>
        }
      >
          <SprintsSettings
            sprints={sprints}
            years={sprintYears}
            canManage={canManage}
            now={ahora.getTime()}
            currentYear={ahora.getFullYear()}
          />
      </CollapsibleCard>

      <CollapsibleCard
        title="Processes"
        description={
          <>
            Which phases and stages make up a project in the tribe. It is what keeps the process from living in a spreadsheet and splitting into copies: there is a single definition here, and every save publishes a new version without moving the projects already born from the previous one. A tribe with no processes defined creates its projects empty, as always.
          </>
        }
      >
          <ProcessTemplatesSettings
            templates={templates}
            writableTribes={tribusEditables}
            canManage={puedeDefinirProcesos}
          />
      </CollapsibleCard>

      <CollapsibleCard
        title="Google Chat"
        id="google-chat"
        defaultOpen={Boolean(chatResult)}
        description={
          <>
            Lets the assistant read the Google Chat spaces you choose, so a delay a supplier mentions in chat shows up next to the plan. It is yours alone: nobody else, not even an administrator, picks which of your chats are read.
          </>
        }
      >
          <GoogleChatSettings
            status={chatNow.status}
            lastUsedAt={chatNow.lastUsedAt?.toISOString() ?? null}
            available={chatAvailable}
            chosen={chatNow.spaces.map((s) => s.spaceName)}
            result={chatResult}
          />
      </CollapsibleCard>

      {puedeTenerCredencial && (
        <CollapsibleCard
          title="MCP access"
          id="mcp-access"
          description={
            <>
              Your credentials to use Roadmap IT from Claude or another assistant. Each one acts as you, with your permissions: nobody else sees or manages them here.
            </>
          }
        >
          <McpCredentials credentials={misCredenciales} baseUrl={baseUrl} own />
        </CollapsibleCard>
      )}

      <CollapsibleCard
        title="Gmail"
        id="gmail"
        defaultOpen={Boolean(gmailResult)}
        description={
          <>
            Lets the assistant search your mail for project updates and prepare drafts, new or replies, that you review and send from Gmail. Roadmap IT never sends email. It is yours alone: nobody else, not even an administrator, connects it for you.
          </>
        }
      >
          <GmailSettings
            status={gmailNow.status}
            lastUsedAt={gmailNow.lastUsedAt?.toISOString() ?? null}
            result={gmailResult}
          />
      </CollapsibleCard>

      <CollapsibleCard
        title="Derived values"
        description={
          <>
            A project&apos;s progress and hours are not computed on view: they are stored when something changes, so a screen does not fire twenty queries. The trade-off is that fixing the formula does not touch what was already stored. This recomputes everything. It is safe to run as many times as needed: it only rewrites what is derived.
          </>
        }
      >
          <RecomputeDerived canManage={canManage} />
      </CollapsibleCard>

      <CollapsibleCard
        title="Estimation factors"
        description={
          <>
            The team develops with Claude Max, so the estimates entered overstate the real time. These factors adjust the number: <strong>suggested = estimated × factor</strong>. Recalibrate them
            against what actually ends up happening.
          </>
        }
      >
          <Table>
            <THead>
              <TR>
                <TH>Work kind</TH>
                <TH>Criterion</TH>
                <TH>Factor</TH>
                <TH>Effect</TH>
              </TR>
            </THead>
            <TBody>
              {factors.map((f) => (
                <EstimationFactorRow key={f.id} row={f} canManage={canManage} />
              ))}
            </TBody>
          </Table>
          {!canManage && (
            <p className="mt-3 text-xs text-muted-foreground">
              Only an administrator can change these values.
            </p>
          )}
      </CollapsibleCard>

      <ComingSoon
        title="Categories and statuses"
        description="Managing categories and statuses will be enabled later."
        phase="Phase 1"
      />
    </div>
  );
}
