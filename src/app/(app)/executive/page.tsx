import type { Metadata } from "next";
import { Download, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { getExecutiveSummary } from "@/modules/executive/queries";
import { buildExecutiveHtml } from "@/modules/executive/html";
import { listRoadmaps } from "@/modules/roadmaps/queries";
import { getActiveSquad, resolveDefaultRoadmapId } from "@/lib/squad-context";
import { SquadChip } from "@/components/shared/squad-chip";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Executive summary" };

// Siempre datos frescos (no cachear el snapshot).
export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;

export default async function ExecutivePage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  await requireUser();
  const sp = await searchParams;
  const active = await getActiveSquad();
  const roadmapId = await resolveDefaultRoadmapId(active.squadId, sp.roadmapId);
  const [roadmaps, summary] = await Promise.all([
    listRoadmaps(active.scopeIds),
    getExecutiveSummary(roadmapId, active.scopeIds),
  ]);
  const html = buildExecutiveHtml(summary);

  // Query string para las rutas de descarga/apertura (respeta el roadmap y el squad activo).
  const squadParam = active.squadId ? `squadId=${encodeURIComponent(active.squadId)}` : "";
  const qs = [
    sp.roadmapId ? `roadmapId=${encodeURIComponent(sp.roadmapId)}` : "",
    squadParam,
  ]
    .filter(Boolean)
    .join("&");
  const dlQs = ["download=1", sp.roadmapId ? `roadmapId=${encodeURIComponent(sp.roadmapId)}` : "", squadParam]
    .filter(Boolean)
    .join("&");

  return (
    <div>
      <PageHeader
        title="Executive summary"
        description={`Alcance: ${summary.scopeLabel} · data as of ${summary.asOf}.`}
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      >
        {/* Rutas de API (no páginas); hrefs dinámicos, no aplica no-html-link-for-pages. */}
        <Button asChild variant="secondary">
          <a href={`/api/export/executive-html${qs ? `?${qs}` : ""}`} target="_blank" rel="noopener">
            <ExternalLink />
            Open in tab
          </a>
        </Button>
        <Button asChild>
          <a href={`/api/export/executive-html?${dlQs}`}>
            <Download />
            Download HTML
          </a>
        </Button>
      </PageHeader>

      <FilterBar
        path="/executive"
        params={sp}
        fields={[
          {
            kind: "select",
            name: "roadmapId",
            label: "Roadmap",
            all: "All roadmaps (global)",
            value: roadmapId ?? "",
            className: "w-72",
            options: roadmaps.map((r) => ({ value: r.id, label: r.name })),
          },
        ]}
      />

      <iframe
        title="Executive summary"
        srcDoc={html}
        className="w-full rounded-xl border border-border bg-background"
        style={{ height: "calc(100vh - 250px)", minHeight: 640 }}
      />
    </div>
  );
}
