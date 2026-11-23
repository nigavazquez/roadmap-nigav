import type { ExecProject, ExecSummary } from "./queries";
import { BRAND_NAME } from "@/config/brand";
import {
  ADHOC_STATUS_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/config/enums";

/**
 * Genera el "Resumen ejecutivo" como un documento HTML autocontenido
 * (CSS embebido, sin JavaScript ni dependencias externas). Se usa tanto para
 * la vista embebida en la app como para la descarga de un archivo único que
 * pueda compartirse (p. ej. con dirección) sin necesidad de iniciar sesión.
 */

type Tone = "ok" | "info" | "warn" | "bad" | "slate" | "accent";

/*
  El tono es propio de este documento —su paleta es `ok`/`warn`/`bad`/`slate`,
  seis nombres que no son los de la aplicación porque el HTML se comparte suelto
  y no hereda `globals.css`—, pero la **palabra** sale de `@/config/enums`. Antes
  estaban las dos acá, y la palabra se quedó a medio traducir: este documento
  decía «Planificado» y «Completado» con la interfaz ya en inglés.
*/
const STATUS: Record<string, { label: string; tone: Tone }> = {
  PLANNED: { label: PROJECT_STATUS_LABELS.PLANNED, tone: "slate" },
  IN_PROGRESS: { label: PROJECT_STATUS_LABELS.IN_PROGRESS, tone: "info" },
  IN_REVIEW: { label: PROJECT_STATUS_LABELS.IN_REVIEW, tone: "info" },
  BLOCKED: { label: PROJECT_STATUS_LABELS.BLOCKED, tone: "bad" },
  AT_RISK: { label: PROJECT_STATUS_LABELS.AT_RISK, tone: "warn" },
  COMPLETED: { label: PROJECT_STATUS_LABELS.COMPLETED, tone: "ok" },
  CANCELLED: { label: PROJECT_STATUS_LABELS.CANCELLED, tone: "slate" },
  NOT_STARTED: { label: PROJECT_STATUS_LABELS.NOT_STARTED, tone: "slate" },
};
const PRIO: Record<string, { label: string; tone: Tone }> = {
  CRITICAL: { label: PRIORITY_LABELS.CRITICAL, tone: "bad" },
  HIGH: { label: PRIORITY_LABELS.HIGH, tone: "warn" },
  MEDIUM: { label: PRIORITY_LABELS.MEDIUM, tone: "info" },
  LOW: { label: PRIORITY_LABELS.LOW, tone: "slate" },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86400000;

const st = (s: string) => STATUS[s] ?? { label: s, tone: "slate" as Tone };
const pr = (p: string) => PRIO[p] ?? { label: p, tone: "slate" as Tone };
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmt = (s: string | null) => {
  if (!s) return "—";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
};

function health(p: ExecProject, today: Date): { tone: Tone; txt: string } {
  if (p.status === "COMPLETED") return { tone: "ok", txt: "Delivered" };
  if (p.status === "PLANNED" && !p.end) return { tone: "slate", txt: "No date" };
  const dl = p.end ? Math.round((+parse(p.end) - +today) / DAY) : null;
  if (dl !== null && dl < 0) return { tone: "bad", txt: "Overdue" };
  if (p.status === "IN_PROGRESS" && p.progress === 0) return { tone: "warn", txt: "No progress" };
  if (dl !== null && dl <= 14) return { tone: "warn", txt: "Due soon" };
  return { tone: "ok", txt: "On track" };
}

export function buildExecutiveHtml(s: ExecSummary): string {
  const P = s.projects;
  const n = P.length;
  const today = parse(s.today);
  const daysLeft = (end: string) => Math.round((+parse(end) - +today) / DAY);
  const byStatus = (k: string) => P.filter((p) => p.status === k).length;

  const avg = n ? Math.round(P.reduce((a, p) => a + p.progress, 0) / n) : 0;
  const doneT = P.reduce((a, p) => a + p.done, 0);
  const totT = P.reduce((a, p) => a + p.total, 0);
  const blocked = P.filter((p) => p.status === "BLOCKED");
  const risksHigh = P.reduce((a, p) => a + p.risksHigh, 0);
  const slaP = P.filter((p) => p.sla);
  const noDateP = P.filter((p) => !p.end);
  const inProg = byStatus("IN_PROGRESS");
  const planned = byStatus("PLANNED");
  const stalled = P.filter((p) => p.status === "IN_PROGRESS" && p.progress === 0);

  /* ---- Stat cards ---- */
  const stats = [
    { k: "Projects", v: String(n), d: `${inProg} in progress · ${planned} planned`, cls: "", accent: true },
    { k: "Average progress", v: `${avg}%`, d: `${doneT}/${totT} tasks completed`, cls: "info" },
    { k: "Completed", v: String(byStatus("COMPLETED")), d: `of ${n} projects`, cls: "ok" },
    { k: "Blocked", v: String(blocked.length), d: blocked.length === 0 ? "no active blockers" : "need attention", cls: blocked.length === 0 ? "ok" : "bad" },
    { k: "High/critical risks", v: String(risksHigh), d: `${P.filter((p) => p.risksHigh > 0).length} projects at high risk`, cls: risksHigh > 0 ? "warn" : "ok" },
    { k: "Committed SLAs", v: `${slaP.length}/${n}`, d: `${noDateP.length} projects with no date`, cls: "" },
  ];
  const statsHtml = stats
    .map((c) => `<div class="stat ${c.accent ? "accent" : ""}"><div class="k">${c.k}</div><div class="v ${c.cls}">${c.v}</div><div class="d">${c.d}</div></div>`)
    .join("");

  /* ---- Donut ---- */
  const order = ["IN_PROGRESS", "PLANNED", "COMPLETED", "AT_RISK", "BLOCKED", "NOT_STARTED", "CANCELLED"];
  const R = 54, C = 2 * Math.PI * R, cx = 66, cy = 66;
  let off = 0;
  const arcs = order
    .map((k) => ({ k, c: byStatus(k) }))
    .filter((x) => x.c > 0)
    .map((x) => {
      const len = n ? (C * x.c) / n : 0;
      const el = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" style="stroke:var(--${st(x.k).tone})" stroke-width="20" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" stroke-linecap="butt"/>`;
      off += len;
      return el;
    })
    .join("");
  const legendKeys = order.filter((k) => byStatus(k) > 0);
  const legendHtml = legendKeys
    .map((k) => `<div class="row"><span class="dot" style="background:var(--${st(k).tone})"></span>${st(k).label}<span class="n">${byStatus(k)}</span></div>`)
    .join("");
  const donutHtml = `<div class="donut-wrap">
    <div class="donut">
      <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label="By status">
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" style="stroke:var(--border2)" stroke-width="20"/>${arcs}
      </svg>
      <div class="center"><div class="big">${n}</div><div class="lbl">projects</div></div>
    </div>
    <div class="legend">${legendHtml}</div>
  </div>`;

  /* ---- Progress bars ---- */
  const barsHtml = P.map((p) => {
    const tone = st(p.status).tone;
    return `<div class="bar-row"><div class="nm">${esc(p.name)}</div><div class="pct" style="color:var(--${tone})">${p.progress}%</div>
      <div class="track"><div class="fill" style="width:${Math.max(p.progress, 1.5)}%;background:var(--${tone})"></div></div></div>`;
  }).join("");

  /* ---- Timeline ---- */
  const dated = P.filter((p) => p.start && p.end);
  let timelineHtml: string;
  if (dated.length === 0) {
    timelineHtml = `<div class="hint">No projects with planning dates yet.</div>`;
  } else {
    const minD = Math.min(...dated.map((p) => +parse(p.start!)), +today);
    const maxD = Math.max(...dated.map((p) => +parse(p.end!)), +today);
    const span = Math.max(maxD - minD, DAY);
    const pos = (t: number) => ((t - minD) / span) * 100;
    const ticks: Date[] = [];
    let d = new Date(new Date(minD).getFullYear(), new Date(minD).getMonth(), 1);
    while (+d <= maxD) {
      if (+d >= minD) ticks.push(new Date(+d));
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
    const axisTicks = ticks
      .map((t) => `<span class="tl-tick" style="left:${pos(+t).toFixed(1)}%">${MONTHS[t.getMonth()]}</span>`)
      .join("");
    const todayPct = pos(+today).toFixed(1);
    const rows = P.map((p) => {
      let lane: string;
      if (p.start && p.end) {
        const l = pos(+parse(p.start));
        const w = Math.max(pos(+parse(p.end)) - l, 1.5);
        const end = l + w;
        const tone = st(p.status).tone;
        if (w >= 6) {
          // Barra ancha: etiqueta adentro.
          lane = `<div class="tl-bar" style="left:${l.toFixed(1)}%;width:${w.toFixed(1)}%;background:var(--${tone})"><span>${p.progress}%</span></div>`;
        } else {
          // Barra angosta (ventana muy corta): etiqueta afuera para que no se recorte.
          const labelStyle =
            end <= 85
              ? `left:${end.toFixed(1)}%;margin-left:6px`
              : `right:${(100 - l).toFixed(1)}%;margin-right:6px`;
          lane = `<div class="tl-bar tl-bar--narrow" style="left:${l.toFixed(1)}%;width:${w.toFixed(1)}%;background:var(--${tone})"></div><div class="tl-bar-label" style="${labelStyle}">${p.progress}%</div>`;
        }
      } else {
        lane = `<div class="tl-nodate">No planned date</div>`;
      }
      return `<div class="tl-row"><div class="nm">${esc(p.name)}</div><div class="tl-lane">${lane}</div></div>`;
    }).join("");
    // Eje (meses) y línea de "hoy" comparten el mismo grid [nombre | carril] que
    // las filas, para quedar alineados con las barras (que se posicionan dentro
    // del carril, no del ancho total).
    timelineHtml = `<div class="tl-axis"><div></div><div class="tl-axis-lane">${axisTicks}</div></div>
    <div class="tl-body"><div class="tl-today-layer"><div></div><div class="tl-today-cell"><div class="tl-today" style="left:${todayPct}%"><span class="flag">today</span></div></div></div>${rows}</div>`;
  }

  /* ---- Próximos vencimientos ---- */
  const due = dated
    .filter((p) => p.status !== "COMPLETED")
    .sort((a, b) => +parse(a.end!) - +parse(b.end!));
  const dueHtml = due.length
    ? due
        .map((p) => {
          const dl = daysLeft(p.end!);
          const h = health(p, today);
          return `<div class="due-item"><div class="lead" style="background:var(--${h.tone})"></div>
        <div class="body"><div class="t">${esc(p.name)}</div>
          <div class="m">End ${fmt(p.end)} · ${p.progress}% progress · <span class="pill ${h.tone}" style="padding:1px 7px"><span class="pdot"></span>${h.txt}</span></div></div>
        <div class="rt"><div class="dd" style="color:var(--${h.tone})">${dl}</div><div class="du">days</div></div></div>`;
        })
        .join("")
    : `<div class="hint">No active projects with an end date.</div>`;

  /* ---- Proyectos bloqueados ---- */
  const blockedHtml = blocked.length
    ? blocked
        .map((p) => `<div class="due-item"><div class="lead" style="background:var(--bad)"></div><div class="body"><div class="t">${esc(p.name)}</div><div class="m">Project marked as blocked — review its blockers.</div></div></div>`)
        .join("")
    : `<div class="callout"><div class="ic">✓</div><div><div class="t">No blocked projects</div><div class="m">No active blockers on the projects as of ${s.asOf}.</div></div></div>`;

  /* ---- SLA ---- */
  const slaCards = slaP
    .map((p) => `<div class="sla-card"><div class="h"><span class="nm">${esc(p.name)}</span><span class="pill ${st(p.status).tone}"><span class="pdot"></span>${st(p.status).label}</span></div><div class="txt">${esc(p.sla!)}</div></div>`)
    .join("");
  const slaMissing = noDateSlaCard(P);
  const slaHtml = slaCards + slaMissing;

  /* ---- Pedidos urgentes (trabajo no planificado) ---- */
  const ADHOC_ST: Record<string, { label: string; tone: Tone }> = {
    PENDING: { label: ADHOC_STATUS_LABELS.PENDING, tone: "warn" },
    IN_PROGRESS: { label: ADHOC_STATUS_LABELS.IN_PROGRESS, tone: "info" },
    DONE: { label: ADHOC_STATUS_LABELS.DONE, tone: "ok" },
    CANCELLED: { label: ADHOC_STATUS_LABELS.CANCELLED, tone: "slate" },
  };
  const adHocOpen = s.adHoc.filter((r) => r.status === "PENDING" || r.status === "IN_PROGRESS").length;
  const adHocDone = s.adHoc.filter((r) => r.status === "DONE").length;
  const adHocHtml = s.adHoc.length
    ? s.adHoc
        .map((r) => {
          const stt = ADHOC_ST[r.status] ?? { label: r.status, tone: "slate" as Tone };
          const p2 = pr(r.priority);
          const meta = [
            r.requestedBy ? `Requested by ${esc(r.requestedBy)}` : null,
            `Afecta a: ${r.project ? esc(r.project) : "General"}`,
            `Urgencia ${p2.label.toLowerCase()}`,
            r.dueDate ? `due ${fmt(r.dueDate)}` : null,
            r.impact ? esc(r.impact) : null,
          ]
            .filter(Boolean)
            .join(" · ");
          const dim = r.status === "CANCELLED" ? ' style="opacity:.6"' : "";
          return `<div class="due-item"${dim}><div class="lead" style="background:var(--${stt.tone})"></div>
        <div class="body"><div class="t">${esc(r.title)}</div><div class="m">${meta}</div></div>
        <div class="rt"><span class="pill ${stt.tone}"><span class="pdot"></span>${stt.label}</span></div></div>`;
        })
        .join("")
    : `<div class="callout"><div class="ic">✓</div><div><div class="t">No urgent requests</div><div class="m">No unplanned work recorded as of ${s.asOf}.</div></div></div>`;

  /* ---- Tabla ---- */
  const rowsHtml = P.map((p) => {
    const s2 = st(p.status), p2 = pr(p.priority);
    const dl = p.end && p.status !== "COMPLETED" ? daysLeft(p.end) : null;
    const dcol = dl === null ? "var(--muted)" : dl < 0 ? "var(--bad)" : dl <= 14 ? "var(--warn)" : "var(--ink)";
    return `<tr>
      <td class="name">${esc(p.name)}<div class="cat">${esc(p.cat)}</div></td>
      <td><span class="pill ${s2.tone}"><span class="pdot"></span>${s2.label}</span></td>
      <td><span class="pill ${p2.tone}">${p2.label}</span></td>
      <td class="right"><div class="mini"><div class="mtrack"><div class="mfill" style="width:${Math.max(p.progress, 2)}%;background:var(--${s2.tone})"></div></div><b>${p.progress}%</b></div></td>
      <td>${fmt(p.start)}</td>
      <td>${fmt(p.end)}</td>
      <td class="center" style="color:${dcol};font-weight:700">${dl === null ? "—" : dl}</td>
      <td class="center">${p.risksHigh > 0 ? `<span class="pill warn">${p.risksHigh}</span>` : '<span style="color:var(--muted)">0</span>'}</td>
      <td class="center">${p.sla ? '<span class="pill ok">Yes</span>' : '<span style="color:var(--muted)">—</span>'}</td>
    </tr>`;
  }).join("");

  /* ---- Footer ---- */
  const footBits: string[] = [];
  if (noDateP.length) footBits.push(`${noDateP.length} project(s) with no planning date defined (${noDateP.map((p) => esc(p.name)).join(", ")})`);
  if (stalled.length) footBits.push(`${stalled.length} project(s) show as "in progress" with 0% progress (${stalled.map((p) => esc(p.name)).join(", ")}) — worth updating the progress or reviewing the start`);
  if (risksHigh > 0) footBits.push(`${risksHigh} high/critical risks concentrated in ${P.filter((p) => p.risksHigh > 0).map((p) => esc(p.name)).join(" and ")}`);
  if (s.adHoc.length) footBits.push(`${s.adHoc.length} urgent request(s) outside the roadmap (${adHocOpen} open, ${adHocDone} completed) handled in the period, competing for time with the projects`);
  const footHtml = `<b>Source:</b> ${BRAND_NAME} · snapshot as of ${s.asOf}. ${footBits.length ? `<b>Notes:</b> ${footBits.join("; ")}.` : ""}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Executive Summary · ${esc(s.scopeLabel)} · ${BRAND_NAME}</title>
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div>
      <p class="eyebrow">Technology area — ${esc(s.scopeLabel)}</p>
      <h1>Executive Summary — Project Roadmap</h1>
      <div class="sub">Consolidated status of the Technology area projects for management review.</div>
    </div>
    <div class="asof">Data as of<b>${s.asOf}</b><span>${n} projects · ${esc(s.scopeLabel)}</span></div>
  </header>

  <div class="stats">${statsHtml}</div>

  <section class="grid g2">
    <div class="card"><h2>Project status</h2><p class="hint">Projects broken down by status.</p>${donutHtml}</div>
    <div class="card"><h2>Progress by project</h2><p class="hint">Percentage of progress for each project.</p><div class="bars">${barsHtml}</div></div>
  </section>

  <section class="card">
    <h2>Planning schedule</h2>
    <p class="hint">Planned windows (start → end) and where they sit against today. Projects with no date need defining.</p>
    <div class="tl">${timelineHtml}</div>
  </section>

  <section class="grid g2b">
    <div class="card"><h2>Upcoming due dates</h2><p class="hint">Active projects with an end date, ordered by urgency.</p><div class="due">${dueHtml}</div></div>
    <div class="card"><h2>Blocked projects</h2><p class="hint">Active blockers and their reason.</p>${blockedHtml}</div>
  </section>

  <section class="card">
    <h2>Urgent requests (unplanned work)</h2>
    <p class="hint">Tasks outside the roadmap that you were asked for and that consume time (open and already handled), affecting project progress.</p>
    <div class="due">${adHocHtml}</div>
  </section>

  <section class="card">
    <h2>Committed SLAs</h2>
    <p class="hint">Service level commitments defined at project level.</p>
    <div class="sla-grid">${slaHtml}</div>
  </section>

  <section class="card">
    <h2>Project detail</h2>
    <p class="hint">Full view: status, priority, progress, planned window, high risks and SLA.</p>
    <div class="tbl-scroll"><table>
      <thead><tr><th>Project</th><th>Status</th><th>Priority</th><th class="right">Progress</th><th>Start</th><th>End</th><th class="center">Days</th><th class="center">High risks</th><th class="center">SLA</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table></div>
  </section>

  <div class="foot">${footHtml}</div>
</div>
</body>
</html>`;
}

function noDateSlaCard(P: ExecProject[]): string {
  const without = P.filter((p) => !p.sla);
  if (without.length === 0) return "";
  return `<div class="sla-card" style="border-style:dashed"><div class="h"><span class="nm" style="color:var(--muted)">${without.length} project(s) with no SLA defined</span></div><div class="txt">${without.map((p) => esc(p.name)).join(", ")} do not have a service level commitment entered yet.</div></div>`;
}

const CSS = `
  :root{
    --font: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --bg:#eef1f6; --panel:#ffffff; --panel2:#f8fafc; --ink:#0f172a; --muted:#5b6b82;
    --border:#e3e8f0; --border2:#eceff4; --accent:#0273d9; --accent-ink:#014a86;
    --ok:#0ea371; --ok-soft:#e6f6ef; --info:#2f6bed; --info-soft:#e7effe;
    --warn:#d98a04; --warn-soft:#fdf2dd; --bad:#dc3a45; --bad-soft:#fdeaeb;
    --slate:#64748b; --slate-soft:#eef1f5; --accent-soft:#ebf4fc;
    --shadow:0 1px 2px rgba(15,23,42,.04), 0 4px 16px rgba(15,23,42,.05);
  }
  @media (prefers-color-scheme: dark){
    :root{
      --bg:#0a0e15; --panel:#121a27; --panel2:#0f1622; --ink:#e8edf5; --muted:#93a3ba;
      --border:#1e2a3c; --border2:#1a2534; --accent:#4aa3ea; --accent-ink:#a8d5f7;
      --ok:#34d399; --ok-soft:#0f2a20; --info:#60a5fa; --info-soft:#12233f;
      --warn:#fbbf24; --warn-soft:#332404; --bad:#f87171; --bad-soft:#341417;
      --slate:#94a3b8; --slate-soft:#1a2434; --accent-soft:#0d2438;
      --shadow:0 1px 2px rgba(0,0,0,.3), 0 6px 20px rgba(0,0,0,.35);
    }
  }
  :root[data-theme="dark"]{
    --bg:#0a0e15; --panel:#121a27; --panel2:#0f1622; --ink:#e8edf5; --muted:#93a3ba;
    --border:#1e2a3c; --border2:#1a2534; --accent:#4aa3ea; --accent-ink:#a8d5f7;
    --ok:#34d399; --ok-soft:#0f2a20; --info:#60a5fa; --info-soft:#12233f;
    --warn:#fbbf24; --warn-soft:#332404; --bad:#f87171; --bad-soft:#341417;
    --slate:#94a3b8; --slate-soft:#1a2434; --accent-soft:#0d2438;
  }
  :root[data-theme="light"]{
    --bg:#eef1f6; --panel:#ffffff; --panel2:#f8fafc; --ink:#0f172a; --muted:#5b6b82;
    --border:#e3e8f0; --border2:#eceff4; --accent:#0273d9; --accent-ink:#014a86;
    --ok:#0ea371; --ok-soft:#e6f6ef; --info:#2f6bed; --info-soft:#e7effe;
    --warn:#d98a04; --warn-soft:#fdf2dd; --bad:#dc3a45; --bad-soft:#fdeaeb;
    --slate:#64748b; --slate-soft:#eef1f5; --accent-soft:#ebf4fc;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--font);line-height:1.5;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
  .wrap{max-width:1180px;margin:0 auto;padding:28px 20px 56px}
  header.top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:18px;border-bottom:2px solid var(--border);margin-bottom:22px}
  .eyebrow{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--accent-ink);margin:0 0 6px}
  h1{font-size:26px;font-weight:800;letter-spacing:-.02em;margin:0;line-height:1.15}
  .sub{color:var(--muted);font-size:13.5px;margin-top:6px;max-width:60ch}
  .asof{text-align:right;font-size:12px;color:var(--muted)}
  .asof b{display:block;color:var(--ink);font-size:15px;font-weight:700;margin:1px 0}
  .stats{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-bottom:22px}
  .stat{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px 15px;box-shadow:var(--shadow)}
  .stat.accent{border-top:3px solid var(--accent)}
  .stat .k{font-size:11px;font-weight:600;color:var(--muted)}
  .stat .v{font-size:30px;font-weight:800;letter-spacing:-.03em;margin-top:4px;line-height:1}
  .stat .d{font-size:11.5px;color:var(--muted);margin-top:5px}
  .stat .v.ok{color:var(--ok)}.stat .v.warn{color:var(--warn)}.stat .v.bad{color:var(--bad)}.stat .v.info{color:var(--info)}
  .grid{display:grid;gap:16px}
  .g2{grid-template-columns:340px 1fr}
  .g2b{grid-template-columns:1fr 1fr}
  .card{background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:18px 20px;box-shadow:var(--shadow)}
  .card h2{font-size:13px;font-weight:700;margin:0 0 2px}
  .card .hint,.hint{font-size:12px;color:var(--muted);margin:0 0 14px}
  section{margin-bottom:16px}
  .donut-wrap{display:flex;align-items:center;gap:18px}
  .donut{position:relative;flex:0 0 auto}
  .donut .center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
  .donut .center .big{font-size:28px;font-weight:800;line-height:1}
  .donut .center .lbl{font-size:10.5px;color:var(--muted);margin-top:2px}
  .legend{display:flex;flex-direction:column;gap:9px;font-size:13px;flex:1}
  .legend .row{display:flex;align-items:center;gap:9px}
  .legend .dot{width:11px;height:11px;border-radius:3px;flex:0 0 auto}
  .legend .row .n{margin-left:auto;font-weight:700}
  .bars{display:flex;flex-direction:column;gap:12px}
  .bar-row{display:grid;grid-template-columns:1fr auto;gap:4px 10px;align-items:center}
  .bar-row .nm{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .bar-row .pct{font-size:12.5px;font-weight:700;text-align:right}
  .track{grid-column:1 / -1;height:9px;border-radius:6px;background:var(--slate-soft);overflow:hidden}
  .fill{height:100%;border-radius:6px}
  .tl-axis{display:grid;grid-template-columns:220px 1fr;gap:12px;margin-bottom:6px}
  .tl-axis-lane{position:relative;height:18px;border-bottom:1px dashed var(--border)}
  .tl-tick{position:absolute;top:0;transform:translateX(-50%);font-size:10.5px;color:var(--muted);white-space:nowrap}
  .tl-body{position:relative}
  .tl-today-layer{position:absolute;inset:0;display:grid;grid-template-columns:220px 1fr;gap:12px;pointer-events:none;z-index:3}
  .tl-today-cell{position:relative}
  .tl-row{display:grid;grid-template-columns:220px 1fr;align-items:center;gap:12px;padding:5px 0}
  .tl-row .nm{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tl-lane{position:relative;height:22px;border-radius:6px;background:var(--panel2);border:1px solid var(--border2)}
  .tl-bar{position:absolute;top:3px;height:16px;border-radius:5px;display:flex;align-items:center;min-width:6px;overflow:hidden}
  .tl-bar span{font-size:10px;font-weight:700;color:#fff;padding:0 6px;white-space:nowrap}
  .tl-bar--narrow{min-width:8px}
  .tl-bar-label{position:absolute;top:50%;transform:translateY(-50%);font-size:10px;font-weight:700;color:var(--ink);white-space:nowrap}
  .tl-nodate{position:absolute;top:3px;left:8px;height:16px;display:flex;align-items:center;font-size:10.5px;color:var(--muted);font-style:italic}
  .tl-today{position:absolute;top:0;bottom:0;width:2px;background:var(--bad)}
  .tl-today .flag{position:absolute;top:-16px;left:50%;transform:translateX(-50%);font-size:10px;font-weight:700;color:var(--bad)}
  .pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap;line-height:1.3}
  .pill.ok{background:var(--ok-soft);color:var(--ok)}.pill.info{background:var(--info-soft);color:var(--info)}
  .pill.warn{background:var(--warn-soft);color:var(--warn)}.pill.bad{background:var(--bad-soft);color:var(--bad)}
  .pill.slate{background:var(--slate-soft);color:var(--slate)}.pill.accent{background:var(--accent-soft);color:var(--accent-ink)}
  .pill .pdot{width:6px;height:6px;border-radius:50%;background:currentColor}
  .due{display:flex;flex-direction:column;gap:10px}
  .due-item{display:flex;align-items:center;gap:12px;padding:11px 13px;border:1px solid var(--border);border-radius:10px;background:var(--panel2)}
  .due-item .lead{width:4px;align-self:stretch;border-radius:3px;flex:0 0 auto}
  .due-item .body{flex:1;min-width:0}
  .due-item .t{font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .due-item .m{font-size:11.5px;color:var(--muted);margin-top:2px}
  .due-item .rt{text-align:right;flex:0 0 auto}
  .due-item .rt .dd{font-size:18px;font-weight:800;line-height:1}
  .due-item .rt .du{font-size:10px;color:var(--muted)}
  .callout{display:flex;gap:13px;align-items:center;padding:16px 18px;border-radius:12px;border:1px solid var(--ok);background:var(--ok-soft)}
  .callout .ic{width:38px;height:38px;border-radius:10px;background:var(--ok);color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;flex:0 0 auto}
  .callout .t{font-size:15px;font-weight:800;color:var(--ok)}
  .callout .m{font-size:12.5px;color:var(--muted);margin-top:2px}
  .sla-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .sla-card{border:1px solid var(--border);border-radius:11px;padding:14px 15px;background:var(--panel2)}
  .sla-card .h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
  .sla-card .h .nm{font-size:12.5px;font-weight:700}
  .sla-card .txt{font-size:12px;color:var(--muted);line-height:1.55}
  .tbl-scroll{overflow-x:auto;border:1px solid var(--border);border-radius:12px}
  table{border-collapse:collapse;width:100%;min-width:820px;font-size:12.5px}
  thead th{background:var(--panel2);text-align:left;font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);font-weight:700;padding:11px 12px;border-bottom:1px solid var(--border);white-space:nowrap}
  tbody td{padding:11px 12px;border-bottom:1px solid var(--border2);vertical-align:middle}
  tbody tr:last-child td{border-bottom:none}
  td.name{font-weight:700;max-width:240px}
  td.name .cat{font-weight:500;color:var(--muted);font-size:11px;margin-top:2px}
  td .mini{display:inline-flex;align-items:center;gap:7px;justify-content:flex-end}
  td .mtrack{width:70px;height:7px;border-radius:5px;background:var(--slate-soft);overflow:hidden}
  td .mfill{height:100%}
  .right{text-align:right}.center{text-align:center}
  .foot{margin-top:22px;font-size:11.5px;color:var(--muted);border-top:1px solid var(--border);padding-top:14px;line-height:1.6}
  .foot b{color:var(--ink)}
  @media (max-width:900px){.stats{grid-template-columns:repeat(3,1fr)}.g2,.g2b,.sla-grid{grid-template-columns:1fr}.tl-row,.tl-axis,.tl-today-layer{grid-template-columns:130px 1fr}}
  @media (max-width:560px){.stats{grid-template-columns:repeat(2,1fr)}}
`;
