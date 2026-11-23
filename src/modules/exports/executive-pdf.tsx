import "server-only";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  RISK_LEVEL_LABELS,
} from "@/config/enums";
import { formatCurrency } from "@/lib/utils";
import type { ExecutiveData } from "./executive";
import { BRAND_HEX, BRAND_NAME } from "@/config/brand";

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 9, color: "#0f172a", fontFamily: "Helvetica" },
  h1: { fontSize: 18, fontFamily: "Helvetica-Bold", color: BRAND_HEX.primary },
  sub: { fontSize: 9, color: "#64748b", marginTop: 2 },
  section: { marginTop: 18, fontSize: 12, fontFamily: "Helvetica-Bold" },
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  stat: {
    width: "23%",
    border: "1 solid #e2e8f0",
    borderRadius: 6,
    padding: 8,
  },
  statLabel: { fontSize: 7, color: "#64748b", textTransform: "uppercase" },
  statValue: { fontSize: 14, fontFamily: "Helvetica-Bold", marginTop: 2 },
  tableHead: {
    flexDirection: "row",
    backgroundColor: "#eef2ff",
    borderBottom: "1 solid #c7d2fe",
    paddingVertical: 4,
    paddingHorizontal: 4,
    marginTop: 8,
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
  },
  row: {
    flexDirection: "row",
    borderBottom: "1 solid #eef2f7",
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  cName: { width: "30%" },
  cRoadmap: { width: "22%" },
  cStatus: { width: "16%" },
  cPrio: { width: "12%" },
  cProg: { width: "8%", textAlign: "right" },
  cOwner: { width: "22%" },
  riskRow: { flexDirection: "row", paddingVertical: 3 },
});

function ExecutiveDoc({
  data,
  generatedAt,
}: {
  data: ExecutiveData;
  generatedAt: string;
}) {
  const d = data.dashboard;
  const stats: { label: string; value: string }[] = [
    { label: "Projects", value: String(d.totalProjects) },
    { label: "In progress", value: String(d.statusCounts.IN_PROGRESS ?? 0) },
    { label: "Completed", value: String(d.statusCounts.COMPLETED ?? 0) },
    { label: "At risk", value: String(d.statusCounts.AT_RISK ?? 0) },
    { label: "Blocked", value: String(d.statusCounts.BLOCKED ?? 0) },
    { label: "Overdue tasks", value: String(d.tasksOverdue) },
    { label: "Overall progress", value: `${d.overallProgress}%` },
    {
      label: "Budget actual/planned",
      value: `${formatCurrency(d.budgetActual)} / ${formatCurrency(d.budgetPlanned)}`,
    },
  ];

  return (
    <Document>
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>Informe Ejecutivo — {BRAND_NAME}</Text>
        <Text style={s.sub}>Technology area · Generated on {generatedAt}</Text>

        <Text style={s.section}>Summary</Text>
        <View style={s.statsRow}>
          {stats.map((st) => (
            <View key={st.label} style={s.stat}>
              <Text style={s.statLabel}>{st.label}</Text>
              <Text style={s.statValue}>{st.value}</Text>
            </View>
          ))}
        </View>

        <Text style={s.section}>Projects</Text>
        <View style={s.tableHead}>
          <Text style={s.cName}>Project</Text>
          <Text style={s.cRoadmap}>Roadmap</Text>
          <Text style={s.cStatus}>Status</Text>
          <Text style={s.cPrio}>Priority</Text>
          <Text style={s.cProg}>Progress</Text>
          <Text style={s.cOwner}>Owner</Text>
        </View>
        {data.projects.map((p, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={s.cName}>{p.name}</Text>
            <Text style={s.cRoadmap}>{p.roadmap}</Text>
            <Text style={s.cStatus}>
              {PROJECT_STATUS_LABELS[p.status as keyof typeof PROJECT_STATUS_LABELS] ?? p.status}
            </Text>
            <Text style={s.cPrio}>
              {PRIORITY_LABELS[p.priority as keyof typeof PRIORITY_LABELS] ?? p.priority}
            </Text>
            <Text style={s.cProg}>{p.progress}%</Text>
            <Text style={s.cOwner}>{p.owner}</Text>
          </View>
        ))}

        {data.topRisks.length > 0 && (
          <>
            <Text style={s.section}>Top risks</Text>
            {data.topRisks.map((r, i) => (
              <View key={i} style={s.riskRow}>
                <Text>
                  [{RISK_LEVEL_LABELS[r.level as keyof typeof RISK_LEVEL_LABELS] ?? r.level}] {r.title} · {r.project}
                </Text>
              </View>
            ))}
          </>
        )}
      </Page>
    </Document>
  );
}

export async function renderExecutivePdf(
  data: ExecutiveData,
  generatedAt: string
): Promise<Buffer> {
  const buf = await renderToBuffer(
    <ExecutiveDoc data={data} generatedAt={generatedAt} />
  );
  return Buffer.from(buf);
}
