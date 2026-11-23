import "server-only";
import { BRAND_NAME } from "@/config/brand";
import ExcelJS from "exceljs";
import type { ExportDataset } from "./datasets";

function csvEscape(value: string | number): string {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Genera un CSV (con BOM UTF-8 para que Excel respete los acentos). */
export function buildCsv(ds: ExportDataset): string {
  const head = ds.columns.map((c) => csvEscape(c.header)).join(",");
  const lines = ds.rows.map((r) =>
    ds.columns.map((c) => csvEscape(r[c.key] ?? "")).join(",")
  );
  return "﻿" + [head, ...lines].join("\r\n");
}

/** Genera un archivo Excel (.xlsx) como Buffer. */
export async function buildXlsx(ds: ExportDataset): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = BRAND_NAME;
  const ws = wb.addWorksheet(ds.sheet);
  ws.columns = ds.columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: Math.min(50, Math.max(12, c.header.length + 4)),
  }));
  for (const r of ds.rows) ws.addRow(r);
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEEF2FF" },
  };
  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
