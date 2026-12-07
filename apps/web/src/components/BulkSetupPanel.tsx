"use client";

import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import type { BulkSetupJob } from "@mr-store/shared-types";

export interface BulkTemplateColumn {
  key: string;
  required?: boolean;
  example: string;
  enumValues?: string[];
  notes?: string;
}

interface BulkSetupPanelProps {
  title: string;
  description: string;
  fileNamePrefix: string;
  columns: BulkTemplateColumn[];
  extraReferenceRows?: string[][];
  onSubmitCsv: (csvText: string) => Promise<BulkSetupJob>;
  onPollJob: (jobId: string) => Promise<BulkSetupJob>;
  onCompleted?: () => Promise<void> | void;
}

export function BulkSetupPanel({
  title,
  description,
  fileNamePrefix,
  columns,
  extraReferenceRows,
  onSubmitCsv,
  onPollJob,
  onCompleted,
}: BulkSetupPanelProps) {
  const [open, setOpen] = useState(false);
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState<BulkSetupJob | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const sampleCsv = useMemo(() => {
    const header = columns.map((c) => c.key).join(",");
    const row = columns
      .map((c) => {
        const val = c.example;
        return val.includes(",") ? `"${val.replace(/"/g, '""')}"` : val;
      })
      .join(",");
    return `${header}\n${row}`;
  }, [columns]);

  const preview = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed) return null;
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return null;
    const delim = lines[0].includes("\t") && !lines[0].includes(",") ? "\t" : ",";
    const parseLine = (line: string) =>
      line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ""));
    return {
      headers: parseLine(lines[0]),
      rows: lines.slice(1, 6).map(parseLine),
      totalDataRows: Math.max(0, lines.length - 1),
    };
  }, [rawText]);

  const handleDownloadExcel = () => {
    const headerRow = columns.map((c) => c.key);
    const sampleRow = columns.map((c) => c.example);
    const guideRows = [
      ["Column", "Required", "Allowed Values (Enum)", "Example", "Notes"],
      ...columns.map((c) => [
        c.key,
        c.required ? "YES" : "Optional",
        c.enumValues?.join(" | ") ?? "",
        c.example,
        c.notes ?? "",
      ]),
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([headerRow, sampleRow]),
      "Template",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet(guideRows),
      "Instructions",
    );
    if (extraReferenceRows && extraReferenceRows.length > 0) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet(extraReferenceRows),
        "Valid_Values",
      );
    }
    XLSX.writeFile(wb, `${fileNamePrefix}-template.xlsx`);
  };

  const handleDownloadCsv = () => {
    const blob = new Blob([`${sampleCsv}\n`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileNamePrefix}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setJob(null);

    try {
      if (file.name.toLowerCase().endsWith(".csv")) {
        setRawText(await file.text());
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const csv = XLSX.utils.sheet_to_csv(firstSheet, { blankrows: false });
        setRawText(csv);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not read file");
    } finally {
      e.target.value = "";
    }
  };

  const handleRunImport = async () => {
    if (!rawText.trim()) return;
    setSubmitting(true);
    setErrorMsg("");
    setJob(null);

    try {
      let current = await onSubmitCsv(rawText);
      setJob(current);

      let attempts = 0;
      while (
        (current.status === "queued" || current.status === "processing") &&
        attempts < 40
      ) {
        await new Promise((r) => setTimeout(r, 800));
        current = await onPollJob(current.id);
        setJob(current);
        attempts++;
      }

      if (current.inserted_count > 0 && onCompleted) {
        await onCompleted();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Bulk import failed");
    } finally {
      setSubmitting(false);
    }
  };

  const enumColumns = columns.filter((c) => c.enumValues && c.enumValues.length > 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          {open ? "Hide Bulk Import" : "Bulk Setup (Excel / CSV)"}
        </button>
      </div>

      {open && (
        <div className="space-y-4 pt-2 border-t border-slate-100">
          {/* Allowed enum reference */}
          {enumColumns.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-700">Allowed Values:</div>
              {enumColumns.map((c) => (
                <div key={c.key} className="text-slate-600">
                  <span className="font-mono font-bold text-slate-800">{c.key}</span>:{" "}
                  {c.enumValues!.join(" | ")}
                </div>
              ))}
            </div>
          )}

          {/* Step 1: Template Download */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600">1. Template:</span>
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
            >
              Download Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
            >
              Download CSV (.csv)
            </button>
            <button
              type="button"
              onClick={() => setRawText(sampleCsv)}
              className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
            >
              Load Sample into Box
            </button>
          </div>

          {/* Step 2: Upload or Paste */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-600">
                2. Upload .xlsx / .csv OR Paste rows from Excel/Sheets:
              </span>
              <label className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer hover:bg-blue-100">
                Choose File (.xlsx / .csv)
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Paste CSV/Excel rows here...\nHeaders: ${columns.map((c) => c.key).join(",")}`}
              className="w-full border border-slate-200 rounded-xl p-3 font-mono text-xs bg-slate-50 focus:bg-white"
            />
          </div>

          {preview && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-600">
                Preview ({preview.totalDataRows} row
                {preview.totalDataRows === 1 ? "" : "s"} detected — showing up to 5):
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 border-b">
                    <tr>
                      {preview.headers.map((h, i) => (
                        <th key={i} className="px-2.5 py-1.5 text-left font-mono text-slate-600">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map((r, rIdx) => (
                      <tr key={rIdx}>
                        {preview.headers.map((_, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5 text-slate-700">
                            {r[cIdx] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={submitting || !rawText.trim()}
              onClick={() => void handleRunImport()}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-50"
            >
              {submitting ? "Processing in Worker..." : "Start Bulk Setup"}
            </button>
            {rawText && (
              <button
                type="button"
                onClick={() => {
                  setRawText("");
                  setJob(null);
                  setErrorMsg("");
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Clear
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {job && (
            <div
              className={`p-3 rounded-xl border text-xs space-y-2 ${
                job.status === "failed"
                  ? "bg-red-50 border-red-200 text-red-800"
                  : job.status === "completed"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-blue-50 border-blue-200 text-blue-800"
              }`}
            >
              <div className="font-bold flex flex-wrap justify-between gap-2">
                <span>
                  Status: <span className="uppercase">{job.status}</span> — {job.summary_message}
                </span>
                <span className="text-[11px] opacity-80">Also sent to Notifications</span>
              </div>

              {job.errors.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 max-h-40 overflow-y-auto">
                  {job.errors.map((er, i) => (
                    <li key={i}>
                      <strong>{er.row > 0 ? `Row ${er.row}` : "Batch"}</strong> [{er.code}]:{" "}
                      {er.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}